import re
import json
from typing import Tuple, Optional
from ..schemas.verification_feedback import VerificationFeedback
from ..workflow.context import WorkflowContext

class FeedbackValidationError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message

class FeedbackValidator:
    """
    Validates provenance, revision binding, path safety, and integrity
    of external verification feedback from JQube.
    """

    MAX_PAYLOAD_BYTES = 1024 * 1024  # 1 MB

    @classmethod
    def validate_feedback(
        cls,
        feedback: VerificationFeedback,
        ctx: Optional[WorkflowContext]
    ) -> Tuple[bool, Optional[str], Optional[str]]:
        # 1. Payload Size Check
        try:
            payload_str = feedback.model_dump_json()
            if len(payload_str.encode("utf-8")) > cls.MAX_PAYLOAD_BYTES:
                return False, "PAYLOAD_OVERSIZED", f"Feedback payload exceeds maximum size limit of {cls.MAX_PAYLOAD_BYTES} bytes."
        except Exception:
            pass

        # 2. Path Safety Check
        paths_to_check = list(feedback.affected_files)
        if feedback.failure_context and feedback.failure_context.affected_file:
            paths_to_check.append(feedback.failure_context.affected_file)

        for p in paths_to_check:
            norm = p.replace("\\", "/").strip()
            if norm.startswith("/") or re.match(r'^[A-Za-z]:', norm):
                return False, "UNSAFE_PATH", f"Absolute paths are forbidden in feedback: '{p}'."
            segments = [s.lower() for s in norm.split("/") if s]
            if ".." in segments:
                return False, "UNSAFE_PATH", f"Path traversal ('..') detected in feedback target path: '{p}'."
            if any(seg in {".git", "etc", "windows", "system32", "dev", "proc"} for seg in segments):
                return False, "UNSAFE_PATH", f"Forbidden system or git directory in feedback path: '{p}'."

        # 3. Workflow Existence Check
        if not ctx:
            return False, "WORKFLOW_NOT_FOUND", f"Workflow '{feedback.workflow_id}' not found in active state registry."

        # 4. Finding Correlation Check
        expected_finding = ctx.request.finding.finding_id or ctx.request.finding.rule_id
        if feedback.finding_id and expected_finding and feedback.finding_id != expected_finding:
            return False, "FINDING_MISMATCH", f"Finding ID '{feedback.finding_id}' does not match workflow finding '{expected_finding}'."

        # 5. Base Commit SHA Binding Check
        expected_commit = ctx.request.commit_sha or getattr(ctx, "base_commit_sha", None) or (ctx.repository_snapshot.commit_sha if ctx.repository_snapshot else None)
        if feedback.base_commit_sha and expected_commit and feedback.base_commit_sha != expected_commit:
            return False, "COMMIT_MISMATCH", f"Feedback base commit '{feedback.base_commit_sha}' does not match workflow revision '{expected_commit}'."

        # 6. Exact Revision Binding Check
        current_patch = ctx.patch_generation_result
        if not current_patch:
            return False, "NO_ACTIVE_PATCH", f"Workflow '{ctx.workflow_id}' has not produced a candidate patch yet."

        # Exact generation ID check
        if feedback.generation_id != current_patch.generation_id:
            # Check if it was an earlier generation in remediation history
            history_gen_ids = {a.generation_id for a in getattr(ctx, "remediation_history", [])}
            if feedback.generation_id in history_gen_ids:
                return False, "STALE_FEEDBACK", f"Feedback references an older generation '{feedback.generation_id}' (current is '{current_patch.generation_id}')."
            return False, "UNKNOWN_GENERATION", f"Generation ID '{feedback.generation_id}' is unknown in this workflow."

        # Exact patch hash check
        if feedback.patch_hash != current_patch.patch_hash:
            history_hashes = {a.patch_hash for a in getattr(ctx, "remediation_history", [])}
            if feedback.patch_hash in history_hashes:
                return False, "STALE_PATCH_HASH", f"Feedback references an older patch hash '{feedback.patch_hash[:12]}' (current is '{current_patch.patch_hash[:12]}')."
            return False, "UNKNOWN_PATCH_HASH", f"Patch hash '{feedback.patch_hash}' does not match candidate revision '{current_patch.patch_hash}'."

        return True, None, None

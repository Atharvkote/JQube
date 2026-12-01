import hashlib
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Optional, Any

from ..schemas.workflow import (
    ExecutionRequest, ExecutionStatus, RemediationPlan, WorkflowStatus
)
from ..schemas.analysis import FindingContext
from ..schemas.generation import (
    PatchGenerationResult, GeneratedFileChange, GenerationStatus,
    ChangeStrategy, PatchValidationReport
)
from ..context.security import WorkspaceSecurity, SecurityError
from ..workflow.context import WorkflowStateManager, WorkflowContext
from .change_planner import FileChangePlanner
from .coordinator import FileGenerationCoordinator
from .validator import GenerationValidator

logger = logging.getLogger("ragent.generation.engine")

class PatchGenerationEngine:
    """
    Central orchestration engine for repository-aware code and patch generation.
    Produces cryptographically bound, reviewable patch artifacts with zero workspace mutation.
    """

    @classmethod
    async def generate_for_workflow(
        cls,
        workflow_id: str,
        max_retries: int = 2,
        model_provider: Optional[str] = None,
        force_regenerate: bool = False
    ) -> PatchGenerationResult:
        ctx = WorkflowStateManager.get(workflow_id)
        if not ctx:
            raise ValueError(f"Workflow '{workflow_id}' not found in active state registry.")

        if ctx.patch_generation_result and not force_regenerate:
            logger.info(f"Returning existing PatchGenerationResult for workflow '{workflow_id}'.")
            return ctx.patch_generation_result

        if not ctx.execution_request:
            raise ValueError(f"Workflow '{workflow_id}' does not have an active ExecutionRequest.")

        if ctx.execution_request.execution_status == ExecutionStatus.BLOCKED:
            now_iso = datetime.now(timezone.utc).isoformat()
            return PatchGenerationResult(
                generation_id=f"gen-{uuid.uuid4().hex[:12]}",
                workflow_id=workflow_id,
                execution_id=ctx.execution_request.execution_id,
                finding_id=ctx.request.finding.finding_id or "unknown",
                repository_id=ctx.request.repository_id,
                base_commit_sha=ctx.execution_request.base_commit_sha,
                generation_status=GenerationStatus.BLOCKED,
                patch_hash="",
                generation_warnings=["Execution is blocked by plan validation or human approval requirement."],
                generation_errors=[ctx.execution_request.readiness_notes],
                created_at=now_iso,
                completed_at=now_iso
            )

        provider_to_use = model_provider or ctx.request.model_provider
        result = await cls.generate_patch(
            request=ctx.execution_request,
            plan=ctx.remediation_plan,
            finding=ctx.request.finding,
            max_retries=max_retries,
            model_provider=provider_to_use,
            ctx=ctx
        )

        ctx.patch_generation_result = result
        return result

    @classmethod
    async def generate_patch(
        cls,
        request: ExecutionRequest,
        plan: Optional[RemediationPlan] = None,
        finding: Optional[FindingContext] = None,
        max_retries: int = 2,
        model_provider: Optional[str] = None,
        ctx: Optional[WorkflowContext] = None
    ) -> PatchGenerationResult:
        generation_id = f"gen-{uuid.uuid4().hex[:12]}"
        now_iso = datetime.now(timezone.utc).isoformat()
        warnings: List[str] = []
        errors: List[str] = []

        # 1. Intake Validation
        if request.execution_status == ExecutionStatus.BLOCKED:
            return PatchGenerationResult(
                generation_id=generation_id,
                workflow_id=request.workflow_id,
                execution_id=request.execution_id,
                finding_id=finding.finding_id if finding else "unknown",
                base_commit_sha=request.base_commit_sha,
                generation_status=GenerationStatus.BLOCKED,
                patch_hash="",
                generation_warnings=[],
                generation_errors=[f"Execution request is blocked: {request.readiness_notes}"],
                created_at=now_iso,
                completed_at=now_iso
            )

        # 2. Workspace root validation
        try:
            workspace_root = WorkspaceSecurity.validate_workspace_root(request.repository_root)
        except SecurityError as se:
            return PatchGenerationResult(
                generation_id=generation_id,
                workflow_id=request.workflow_id,
                execution_id=request.execution_id,
                finding_id=finding.finding_id if finding else "unknown",
                base_commit_sha=request.base_commit_sha,
                generation_status=GenerationStatus.FAILED,
                patch_hash="",
                generation_warnings=[],
                generation_errors=[f"Workspace security validation rejected repository root: {str(se)}"],
                created_at=now_iso,
                completed_at=now_iso
            )

        # 3. Resolve context and plan if not directly provided
        if not plan or not finding:
            if not ctx:
                ctx = WorkflowStateManager.get(request.workflow_id)
            if ctx:
                plan = plan or ctx.remediation_plan
                finding = finding or ctx.request.finding

        if not plan:
            # Construct synthetic plan from implementation steps
            plan = RemediationPlan(
                plan_id=request.plan_id,
                workflow_id=request.workflow_id,
                finding_id=finding.finding_id if finding else "unknown",
                objective="Remediate identified security vulnerability.",
                root_cause_summary="Vulnerability remediation requested.",
                proposed_strategy="Defensive coding controls.",
                implementation_steps=request.implementation_steps,
                target_files=request.target_files,
                regression_test_strategy="Automated unit test assertion",
                expected_behavior="Secure execution."
            )

        if not finding:
            finding = FindingContext(
                finding_id="find-auto",
                rule_id="security.rule",
                title="Security Remediation",
                severity="HIGH",
                file_path=request.target_files[0] if request.target_files else ""
            )

        # 4. Plan file-level tasks
        try:
            tasks = FileChangePlanner.plan_tasks(plan, workspace_root)
        except Exception as e:
            logger.exception(f"Failed to plan file changes: {e}")
            return PatchGenerationResult(
                generation_id=generation_id,
                workflow_id=request.workflow_id,
                execution_id=request.execution_id,
                finding_id=finding.finding_id or "unknown",
                base_commit_sha=request.base_commit_sha,
                generation_status=GenerationStatus.FAILED,
                patch_hash="",
                generation_warnings=[],
                generation_errors=[f"File change planning error: {str(e)}"],
                created_at=now_iso,
                completed_at=now_iso
            )

        # 5. Coordinate generation across files
        changes, coord_warnings, coord_errors = await FileGenerationCoordinator.coordinate_generation(
            tasks=tasks,
            plan=plan,
            finding=finding,
            workspace_root=workspace_root,
            max_retries=max_retries,
            model_provider=model_provider
        )

        warnings.extend(coord_warnings)
        errors.extend(coord_errors)

        # 6. Categorize file outcomes
        changed_files: List[str] = []
        created_files: List[str] = []
        rewritten_files: List[str] = []
        modified_files: List[str] = []

        for chg in changes:
            if chg.generation_status == GenerationStatus.COMPLETED:
                changed_files.append(chg.file_path)
                if chg.change_strategy in (ChangeStrategy.NEW_FILE_CREATION, ChangeStrategy.TEST_CREATION):
                    created_files.append(chg.file_path)
                elif chg.change_strategy == ChangeStrategy.FULL_FILE_REWRITE:
                    rewritten_files.append(chg.file_path)
                else:
                    modified_files.append(chg.file_path)

        # 7. Compute aggregate patch hash
        normalized_diffs = []
        for chg in changes:
            if chg.unified_diff:
                normalized_diffs.append(chg.unified_diff.strip().replace("\r\n", "\n"))

        concatenated_patch = "\n\n".join(normalized_diffs)
        patch_hash = hashlib.sha256(concatenated_patch.encode("utf-8")).hexdigest() if concatenated_patch else ""

        # Determine overall generation status
        if errors and not changed_files:
            final_status = GenerationStatus.FAILED
        elif errors and changed_files:
            final_status = GenerationStatus.PARTIALLY_COMPLETED
        elif not changed_files:
            final_status = GenerationStatus.FAILED
            errors.append("No file changes were generated.")
        else:
            final_status = GenerationStatus.COMPLETED

        completed_iso = datetime.now(timezone.utc).isoformat()

        report = PatchValidationReport(
            is_valid=(final_status == GenerationStatus.COMPLETED),
            structural_errors=errors,
            security_violations=[],
            warnings=warnings
        )

        return PatchGenerationResult(
            generation_id=generation_id,
            workflow_id=request.workflow_id,
            execution_id=request.execution_id,
            finding_id=finding.finding_id or "unknown",
            repository_id=getattr(ctx.request, "repository_id", None) if ctx else None,
            base_commit_sha=request.base_commit_sha,
            generation_status=final_status,
            generated_file_changes=changes,
            changed_files=changed_files,
            created_files=created_files,
            rewritten_files=rewritten_files,
            modified_files=modified_files,
            total_files_changed=len(changed_files),
            patch_hash=patch_hash,
            generation_warnings=warnings,
            generation_errors=errors,
            structural_validation=report,
            created_at=now_iso,
            completed_at=completed_iso
        )

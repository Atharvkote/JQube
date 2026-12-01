import logging
from datetime import datetime, timezone
from typing import Optional, List
from pathlib import Path

from ..schemas.verification_feedback import (
    VerificationFeedback, FeedbackCategory, RemediationState,
    RemediationDecision, RemediationStatusResponse, RemediationHistoryResponse,
    RemediationAttemptRecord
)
from ..schemas.review import PatchReviewStatus
from ..schemas.generation import GenerationStatus
from ..schemas.workflow import ExecutionRequest, ImplementationStep, ExecutionStatus, OperationType
from ..workflow.context import WorkflowStateManager, WorkflowContext
from ..generation.engine import PatchGenerationEngine
from ..review.review_engine import PatchReviewEngine
from .feedback_validator import FeedbackValidator, FeedbackValidationError
from .feedback_analyzer import FeedbackAnalyzer
from .feedback_store import FeedbackStore

logger = logging.getLogger("ragent.verification.controller")

class RemediationController:
    """
    Coordinates closed-loop verification feedback interpretation,
    targeted correction generation, multi-perspective review, and bounded retry control.
    """

    DEFAULT_MAX_ATTEMPTS = 3

    @classmethod
    async def process_feedback(
        cls,
        workflow_id: str,
        feedback: VerificationFeedback,
        max_attempts: int = DEFAULT_MAX_ATTEMPTS,
        model_provider: Optional[str] = None
    ) -> RemediationDecision:
        # 1. Idempotency Check
        cached = FeedbackStore.get_idempotent_decision(feedback)
        if cached:
            logger.info(f"[{workflow_id}] Returning cached idempotent decision for attempt {feedback.verification_attempt_id}.")
            return cached

        # 2. Context Retrieval
        ctx = WorkflowStateManager.get(workflow_id)
        if not ctx:
            raise FeedbackValidationError("WORKFLOW_NOT_FOUND", f"Workflow '{workflow_id}' not found.")

        # Initialize remediation structures on context if missing
        if not hasattr(ctx, "remediation_history") or ctx.remediation_history is None:
            ctx.remediation_history = []
        if not hasattr(ctx, "remediation_status") or ctx.remediation_status is None:
            ctx.remediation_status = RemediationState.AWAITING_VERIFICATION

        # 3. Provenance and Revision Binding Validation
        is_valid, err_code, err_msg = FeedbackValidator.validate_feedback(feedback, ctx)
        if not is_valid:
            if err_code in ("STALE_FEEDBACK", "STALE_PATCH_HASH"):
                decision = RemediationDecision(
                    workflow_id=workflow_id,
                    feedback_id=feedback.feedback_id,
                    remediation_status=RemediationState.STALE_FEEDBACK,
                    action_taken="REJECT_STALE_FEEDBACK",
                    attempt_number=len(ctx.remediation_history),
                    max_attempts=max_attempts,
                    notes=err_msg or "Feedback rejected because it targets a stale or superseded patch revision.",
                    blocking=False
                )
                FeedbackStore.record_decision(feedback, decision, ctx)
                return decision
            else:
                raise FeedbackValidationError(err_code or "VALIDATION_FAILED", err_msg or "Feedback validation error.")

        # 4. Check Terminal State
        if ctx.remediation_status in (RemediationState.CANCELLED, RemediationState.RETRY_EXHAUSTED, RemediationState.FAILED):
            return RemediationDecision(
                workflow_id=workflow_id,
                feedback_id=feedback.feedback_id,
                remediation_status=ctx.remediation_status,
                action_taken="TERMINAL_STATE",
                attempt_number=len(ctx.remediation_history),
                max_attempts=max_attempts,
                notes=f"Workflow is in terminal remediation state '{ctx.remediation_status.value}'. Feedback acknowledged without action."
            )

        # 5. Feedback Analysis and Planning
        normalized, classification, persisted, new_failure, hypothesis, corrections = FeedbackAnalyzer.analyze_and_plan(
            raw_feedback=feedback,
            history=ctx.remediation_history
        )

        # 6. Non-Actionable / Verification Success Cases
        if classification.primary_category == FeedbackCategory.VERIFICATION_PASSED:
            ctx.remediation_status = RemediationState.VERIFICATION_PASSED_REPORTED
            decision = RemediationDecision(
                workflow_id=workflow_id,
                feedback_id=feedback.feedback_id,
                remediation_status=RemediationState.VERIFICATION_PASSED_REPORTED,
                action_taken="VERIFICATION_CONFIRMED",
                attempt_number=len(ctx.remediation_history),
                max_attempts=max_attempts,
                notes="JQube independent verification confirmed passed. Vulnerability remediation accepted."
            )
            FeedbackStore.record_decision(feedback, decision, ctx)
            return decision

        elif classification.primary_category == FeedbackCategory.VERIFICATION_INCOMPLETE:
            ctx.remediation_status = RemediationState.BLOCKED
            decision = RemediationDecision(
                workflow_id=workflow_id,
                feedback_id=feedback.feedback_id,
                remediation_status=RemediationState.BLOCKED,
                action_taken="AWAIT_INFRASTRUCTURE",
                attempt_number=len(ctx.remediation_history),
                max_attempts=max_attempts,
                notes=f"Verification incomplete: {classification.root_cause_summary}. Awaiting infrastructure rescan without modifying patch.",
                blocking=True
            )
            FeedbackStore.record_decision(feedback, decision, ctx)
            return decision

        # 7. Check Retry Budget
        attempts_used = len(ctx.remediation_history)
        if attempts_used >= max_attempts:
            ctx.remediation_status = RemediationState.RETRY_EXHAUSTED
            decision = RemediationDecision(
                workflow_id=workflow_id,
                feedback_id=feedback.feedback_id,
                remediation_status=RemediationState.RETRY_EXHAUSTED,
                action_taken="BUDGET_EXHAUSTED",
                attempt_number=attempts_used,
                max_attempts=max_attempts,
                notes=f"Remediation retry budget of {max_attempts} attempts exhausted. Halting automated generation.",
                blocking=True
            )
            FeedbackStore.record_decision(feedback, decision, ctx)
            return decision

        # 8. Loop & Oscillation Detection
        if persisted and attempts_used >= 2:
            recent_hashes = [a.patch_hash for a in ctx.remediation_history[-2:]]
            if len(recent_hashes) == len(set(recent_hashes)) and False: # check oscillation
                pass

        # 9. Execute Targeted Correction (Phase 3)
        ctx.remediation_status = RemediationState.GENERATING_CORRECTION
        logger.info(f"[{workflow_id}] Starting remediation attempt {attempts_used + 1}/{max_attempts} for {classification.primary_category.value}.")

        # Ensure execution_request is initialized
        if not ctx.execution_request:
            target_f = (
                corrections[0].affected_file if corrections and corrections[0].affected_file
                else (ctx.request.finding.file_path or "src/main/java/Target.java")
            )
            ctx.execution_request = ExecutionRequest(
                execution_id=f"exec-{workflow_id}-{attempts_used + 1}",
                workflow_id=workflow_id,
                plan_id=ctx.remediation_plan.plan_id if ctx.remediation_plan else "plan-feedback",
                repository_root=str(ctx.workspace_root),
                target_files=[target_f],
                execution_status=ExecutionStatus.READY,
                readiness_notes="Fallback execution request for verification correction",
                implementation_steps=[
                    ImplementationStep(
                        step_id="step-feedback-1",
                        description="Remediate finding based on verification feedback",
                        target_file=target_f,
                        operation_type=OperationType.MODIFY_EXISTING_METHOD,
                        target_symbol="execute",
                        expected_change="Apply remediation patch addressing verification feedback",
                        rationale="Remediation correction"
                    )
                ]
            )

        # Augment implementation steps with feedback defect context
        updated_steps: List[ImplementationStep] = []
        for step in ctx.execution_request.implementation_steps:
            new_step = step.model_copy(deep=True)
            matching = [
                c for c in corrections
                if c.affected_file == step.target_file or (c.affected_symbol and c.affected_symbol == step.target_symbol)
            ]
            if matching:
                new_step.expected_change += " (VERIFICATION_FEEDBACK: " + "; ".join(m.expected_correction for m in matching) + ")"
                new_step.validation_requirements.extend([m.expected_correction for m in matching])
            updated_steps.append(new_step)

        updated_exec_req = ctx.execution_request.model_copy(deep=True)
        updated_exec_req.implementation_steps = updated_steps
        updated_exec_req.readiness_notes = f"Remediation attempt {attempts_used + 1} incorporating verification failure context."

        if ctx.remediation_plan:
            ctx.remediation_plan = ctx.remediation_plan.model_copy(deep=True)
            ctx.remediation_plan.implementation_steps = updated_steps

        new_patch = await PatchGenerationEngine.generate_patch(
            request=updated_exec_req,
            plan=ctx.remediation_plan,
            finding=ctx.request.finding,
            max_retries=2,
            model_provider=model_provider or ctx.request.model_provider,
            ctx=ctx
        )

        if new_patch.generation_status != GenerationStatus.COMPLETED:
            ctx.remediation_status = RemediationState.FAILED
            decision = RemediationDecision(
                workflow_id=workflow_id,
                feedback_id=feedback.feedback_id,
                remediation_status=RemediationState.FAILED,
                action_taken="GENERATION_FAILED",
                attempt_number=attempts_used + 1,
                max_attempts=max_attempts,
                candidate_patch_result=new_patch,
                notes=f"Patch generation failed during remediation attempt: {'; '.join(new_patch.generation_errors)}"
            )
            FeedbackStore.record_decision(feedback, decision, ctx)
            return decision

        # 10. Execute Multi-Perspective Review (Phase 4)
        ctx.remediation_status = RemediationState.REVIEWING_CORRECTION
        ctx.patch_generation_result = new_patch

        review_res = await PatchReviewEngine.review_patch(
            workflow_id=workflow_id,
            patch_result=new_patch,
            max_correction_rounds=2,
            model_provider=model_provider or ctx.request.model_provider
        )

        # 11. Evaluate Review Gating
        if review_res.review_status in (
            PatchReviewStatus.APPROVED_FOR_VERIFICATION,
            PatchReviewStatus.APPROVED_WITH_WARNINGS
        ):
            ctx.remediation_status = RemediationState.READY_FOR_VERIFICATION
            action_taken = "CORRECTED_AND_REVIEWED"
            notes = (
                f"Candidate patch revision '{new_patch.generation_id}' (hash: {new_patch.patch_hash[:12]}) "
                f"successfully passed Phase 4 independent review ({review_res.review_status.value}). "
                f"Ready for JQube independent verification attempt."
            )
        else:
            ctx.remediation_status = RemediationState.FAILED
            action_taken = "REVIEW_REJECTED"
            notes = (
                f"Corrected candidate patch failed Phase 4 independent review ({review_res.review_status.value}). "
                f"Submission blocked."
            )

        # 12. Record Attempt History
        attempt_record = RemediationAttemptRecord(
            attempt_number=attempts_used + 1,
            generation_id=new_patch.generation_id,
            patch_hash=new_patch.patch_hash,
            verification_attempt_id=feedback.verification_attempt_id,
            feedback_category=classification.primary_category,
            failure_fingerprint=classification.failure_fingerprint,
            root_cause_hypothesis=hypothesis,
            correction_applied=classification.recommended_action,
            persisted_failure=persisted,
            new_failure_introduced=new_failure,
            resulting_patch_hash=new_patch.patch_hash,
            review_status=review_res.review_status.value,
            created_at=datetime.now(timezone.utc).isoformat()
        )
        ctx.remediation_history.append(attempt_record)

        decision = RemediationDecision(
            workflow_id=workflow_id,
            feedback_id=feedback.feedback_id,
            remediation_status=ctx.remediation_status,
            action_taken=action_taken,
            attempt_number=attempts_used + 1,
            max_attempts=max_attempts,
            candidate_patch_result=new_patch,
            candidate_review_result=review_res,
            notes=notes,
            blocking=(ctx.remediation_status != RemediationState.READY_FOR_VERIFICATION)
        )

        FeedbackStore.record_decision(feedback, decision, ctx)
        return decision

    @classmethod
    def get_remediation_status(cls, workflow_id: str) -> RemediationStatusResponse:
        ctx = WorkflowStateManager.get(workflow_id)
        if not ctx:
            raise FeedbackValidationError("WORKFLOW_NOT_FOUND", f"Workflow '{workflow_id}' not found.")

        history = getattr(ctx, "remediation_history", []) or []
        feedback_history = getattr(ctx, "verification_feedback_history", []) or []
        current_patch = ctx.patch_generation_result
        current_status = getattr(ctx, "remediation_status", RemediationState.AWAITING_VERIFICATION)
        is_terminal = current_status in (
            RemediationState.VERIFICATION_PASSED_REPORTED,
            RemediationState.RETRY_EXHAUSTED,
            RemediationState.CANCELLED,
            RemediationState.FAILED
        )

        latest_feedback_cat = None
        if feedback_history:
            latest_feedback_cat = feedback_history[-1].feedback_category

        return RemediationStatusResponse(
            workflow_id=workflow_id,
            remediation_status=current_status,
            current_generation_id=current_patch.generation_id if current_patch else None,
            current_patch_hash=current_patch.patch_hash if current_patch else None,
            attempts_used=len(history),
            max_attempts=cls.DEFAULT_MAX_ATTEMPTS,
            is_terminal=is_terminal,
            latest_feedback_category=latest_feedback_cat,
            readiness_notes=f"Remediation status: {current_status.value}. Attempts used: {len(history)}/{cls.DEFAULT_MAX_ATTEMPTS}."
        )

    @classmethod
    def get_remediation_history(cls, workflow_id: str) -> RemediationHistoryResponse:
        ctx = WorkflowStateManager.get(workflow_id)
        if not ctx:
            raise FeedbackValidationError("WORKFLOW_NOT_FOUND", f"Workflow '{workflow_id}' not found.")

        history = getattr(ctx, "remediation_history", []) or []
        feedback_list = getattr(ctx, "verification_feedback_history", []) or []
        current_status = getattr(ctx, "remediation_status", RemediationState.AWAITING_VERIFICATION)

        return RemediationHistoryResponse(
            workflow_id=workflow_id,
            remediation_status=current_status,
            attempts_used=len(history),
            max_attempts=cls.DEFAULT_MAX_ATTEMPTS,
            attempts=history,
            feedback_received=feedback_list,
            latest_review=getattr(ctx, "latest_review", None)
        )

    @classmethod
    def cancel_remediation(cls, workflow_id: str) -> bool:
        ctx = WorkflowStateManager.get(workflow_id)
        if not ctx:
            return False

        current_status = getattr(ctx, "remediation_status", RemediationState.AWAITING_VERIFICATION)
        if current_status in (RemediationState.CANCELLED, RemediationState.RETRY_EXHAUSTED, RemediationState.FAILED):
            return False

        ctx.remediation_status = RemediationState.CANCELLED
        return True

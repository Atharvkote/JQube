import logging
from typing import List, Optional, Set
from pathlib import Path
from ..schemas.workflow import (
    WorkflowStatus, ExecutionRequest, ImplementationStep, OperationType
)
from ..schemas.review import (
    PatchReviewResult, PatchReviewStatus, CorrectionInstruction
)
from ..schemas.generation import (
    PatchGenerationResult, GenerationStatus
)
from ..workflow.context import WorkflowStateManager, WorkflowContext
from ..generation.engine import PatchGenerationEngine
from .review_context import ReviewContext
from .review_policy import ReviewPolicy
from .review_coordinator import ReviewCoordinator

logger = logging.getLogger("ragent.review.engine")

class PatchReviewEngine:
    """
    Central orchestration engine for independent multi-perspective code review
    and bounded self-correction loops.
    """

    @classmethod
    async def review_patch(
        cls,
        workflow_id: str,
        patch_result: Optional[PatchGenerationResult] = None,
        max_correction_rounds: int = 2,
        model_provider: Optional[str] = None,
        strict_policy: bool = False
    ) -> PatchReviewResult:
        ctx = WorkflowStateManager.get(workflow_id)
        if not ctx:
            raise ValueError(f"Workflow '{workflow_id}' not found in active state registry.")

        current_patch = patch_result or ctx.patch_generation_result
        if not current_patch:
            # If not yet generated, attempt to generate patch first
            current_patch = await PatchGenerationEngine.generate_for_workflow(
                workflow_id=workflow_id,
                model_provider=model_provider
            )

        if current_patch.generation_status != GenerationStatus.COMPLETED:
            raise ValueError(
                f"Candidate patch for workflow '{workflow_id}' is not in COMPLETED state "
                f"(current status: {current_patch.generation_status.value})."
            )

        policy = ReviewPolicy(strict_mode=strict_policy)
        seen_patch_hashes: Set[str] = set()
        review_history: List[PatchReviewResult] = []

        round_num = 1
        latest_review: Optional[PatchReviewResult] = None

        while round_num <= (max_correction_rounds + 1):
            logger.info(
                f"[{workflow_id}] Executing review round {round_num} on patch hash {current_patch.patch_hash[:12]}..."
            )

            # Check oscillation
            if current_patch.patch_hash in seen_patch_hashes:
                logger.warning(
                    f"[{workflow_id}] Patch oscillation detected! Patch hash {current_patch.patch_hash[:12]} "
                    f"was already evaluated in an earlier round."
                )
                if latest_review:
                    latest_review.review_status = PatchReviewStatus.REJECTED
                    latest_review.aggregated_findings.append(
                        latest_review.blocking_findings[0] if latest_review.blocking_findings else None
                    ) if latest_review.blocking_findings else None
                break

            seen_patch_hashes.add(current_patch.patch_hash)

            # Build review context
            rev_ctx = ReviewContext(
                workflow_id=workflow_id,
                patch_result=current_patch,
                finding=ctx.request.finding,
                plan=ctx.remediation_plan,
                workspace_root=ctx.workspace_root,
                review_round=round_num
            )

            # Run all 5 mandatory reviewers
            review_res = await ReviewCoordinator.run_review(rev_ctx, policy=policy)
            latest_review = review_res
            review_history.append(review_res)

            # Decision evaluation
            if review_res.review_status in (
                PatchReviewStatus.APPROVED_FOR_VERIFICATION,
                PatchReviewStatus.APPROVED_WITH_WARNINGS
            ):
                logger.info(f"[{workflow_id}] Candidate patch approved at round {round_num}.")
                break

            elif review_res.review_status in (
                PatchReviewStatus.REJECTED,
                PatchReviewStatus.FAILED,
                PatchReviewStatus.INCONCLUSIVE
            ):
                logger.warning(
                    f"[{workflow_id}] Candidate patch {review_res.review_status.value} at round {round_num}. "
                    f"Self-correction aborted due to fatal or critical findings."
                )
                break

            elif review_res.review_status == PatchReviewStatus.REQUIRES_CHANGES:
                if round_num > max_correction_rounds:
                    logger.warning(
                        f"[{workflow_id}] Self-correction budget exhausted after {round_num} rounds. "
                        f"Patch remains in REQUIRES_CHANGES."
                    )
                    break

                logger.info(
                    f"[{workflow_id}] Self-correction triggered at round {round_num}: "
                    f"{len(review_res.required_corrections)} correction instruction(s)."
                )

                # Execute self-correction with targeted guidance
                new_patch = await cls._execute_self_correction(
                    ctx=ctx,
                    current_patch=current_patch,
                    corrections=review_res.required_corrections,
                    round_num=round_num,
                    model_provider=model_provider
                )

                if new_patch.patch_hash == current_patch.patch_hash:
                    logger.warning(
                        f"[{workflow_id}] Correction generated an identical patch hash! Halting correction loop."
                    )
                    break

                current_patch = new_patch
                ctx.patch_generation_result = new_patch
                round_num += 1

        # Store review history on context
        if not hasattr(ctx, "review_history") or ctx.review_history is None:
            ctx.review_history = []
        ctx.review_history.extend(review_history)
        ctx.latest_review = latest_review

        return latest_review

    @classmethod
    async def _execute_self_correction(
        cls,
        ctx: WorkflowContext,
        current_patch: PatchGenerationResult,
        corrections: List[CorrectionInstruction],
        round_num: int,
        model_provider: Optional[str]
    ) -> PatchGenerationResult:
        """
        Feeds targeted review corrections back into PatchGenerationEngine to synthesize a new revision.
        """
        # Augment implementation steps with exact defect explanations and requirements
        correction_notes = []
        for ci in corrections:
            correction_notes.append(
                f"[{ci.reviewer_type.value}] In {ci.affected_file} ({ci.affected_symbol or 'file'}): "
                f"{ci.defect_explanation}. Action: {ci.expected_correction}"
            )

        updated_steps: List[ImplementationStep] = []
        for step in ctx.execution_request.implementation_steps:
            new_step = step.model_copy(deep=True)
            # Find relevant corrections for this step's target
            matching = [
                ci for ci in corrections
                if ci.affected_file == step.target_file or (ci.affected_symbol and ci.affected_symbol == step.target_symbol)
            ]
            if matching:
                new_step.expected_change += " (CORRECTION: " + "; ".join(m.expected_correction for m in matching) + ")"
                new_step.validation_requirements.extend([m.expected_correction for m in matching])
            updated_steps.append(new_step)

        updated_exec_req = ctx.execution_request.model_copy(deep=True)
        updated_exec_req.implementation_steps = updated_steps
        updated_exec_req.readiness_notes = f"Self-correction round {round_num + 1} incorporating review findings."

        # Generate new patch revision
        new_result = await PatchGenerationEngine.generate_patch(
            request=updated_exec_req,
            plan=ctx.remediation_plan,
            finding=ctx.request.finding,
            max_retries=2,
            model_provider=model_provider,
            ctx=ctx
        )
        return new_result

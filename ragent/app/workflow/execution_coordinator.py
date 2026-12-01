import uuid
from typing import Optional
from ..schemas.workflow import (
    ExecutionRequest, ExecutionStatus, RemediationPlan,
    PlanValidationResult
)
from .context import WorkflowContext

class ExecutionCoordinator:

    @classmethod
    def coordinate_execution(
        cls,
        ctx: WorkflowContext,
        plan: RemediationPlan,
        validation: PlanValidationResult
    ) -> ExecutionRequest:
        execution_id = f"exec-{uuid.uuid4().hex[:12]}"
        workspace_str = str(ctx.workspace_root).replace("\\", "/")

        if not validation.is_valid:
            return ExecutionRequest(
                execution_id=execution_id,
                workflow_id=ctx.workflow_id,
                plan_id=plan.plan_id,
                repository_root=workspace_str,
                base_commit_sha=ctx.request.commit_sha or (ctx.repository_snapshot.commit_sha if ctx.repository_snapshot else None),
                target_files=plan.target_files,
                implementation_steps=plan.implementation_steps,
                execution_status=ExecutionStatus.BLOCKED,
                readiness_notes=f"Execution blocked due to plan validation errors: {'; '.join(validation.validation_errors)}",
                requires_human_approval=True
            )

        # Determine human approval requirement
        high_risk = any(step.risk_level.upper() == "HIGH" for step in plan.implementation_steps)
        needs_human = plan.requires_human_review or high_risk or bool(validation.validation_warnings)

        notes = (
            f"Remediation plan '{plan.plan_id}' validated successfully ({validation.outcome.value}). "
            f"Ready for Phase 3 Code Generation Engine dispatch across {len(plan.target_files)} target file(s)."
        )

        return ExecutionRequest(
            execution_id=execution_id,
            workflow_id=ctx.workflow_id,
            plan_id=plan.plan_id,
            repository_root=workspace_str,
            base_commit_sha=ctx.request.commit_sha or (ctx.repository_snapshot.commit_sha if ctx.repository_snapshot else None),
            target_files=plan.target_files,
            implementation_steps=plan.implementation_steps,
            execution_status=ExecutionStatus.READY,
            readiness_notes=notes,
            requires_human_approval=needs_human,
            deferred_to_phase="Phase 3 (Patch Generation Engine)"
        )

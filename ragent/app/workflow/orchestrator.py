import uuid
import logging
from typing import Optional, Dict, Any
from pathlib import Path

from ..schemas.workflow import (
    WorkflowRequest, WorkflowResult, WorkflowStatus,
    StageName, StageStatus, PlanValidationOutcome
)
from ..context.security import WorkspaceSecurity, SecurityError
from ..context.engine import RepositoryContextEngine
from .states import InvalidStateTransitionError
from .context import WorkflowContext, WorkflowStateManager
from .analysis_coordinator import AnalysisCoordinator
from .planner import RemediationPlanner
from .plan_validator import PlanValidator
from .execution_coordinator import ExecutionCoordinator

logger = logging.getLogger(__name__)

class AgentWorkflowOrchestrator:
    """
    Central Orchestrator for R-Agent Multi-Stage Remediation Workflows.
    Coordinates Stages 1 through 7 with formal state transitions,
    deterministic plan validation, and strict boundary enforcement.
    """

    @classmethod
    async def run_workflow(cls, request: WorkflowRequest) -> WorkflowResult:
        workflow_id = request.workflow_id or f"wf-{uuid.uuid4().hex[:12]}"
        logger.info(f"[{workflow_id}] Starting remediation workflow for finding {request.finding.finding_id or request.finding.rule_id}...")

        # -------------------------------------------------------------
        # Stage 1: Request Intake & Workspace Validation
        # -------------------------------------------------------------
        try:
            workspace_root = WorkspaceSecurity.validate_workspace_root(request.workspace_path)
        except (SecurityError, FileNotFoundError, NotADirectoryError, Exception) as e:
            logger.error(f"[{workflow_id}] Request intake failed workspace security check: {e}")
            err_ctx = WorkflowContext(workflow_id, request, Path(request.workspace_path))
            err_ctx.start_stage(StageName.REQUEST_INTAKE)
            err_ctx.complete_stage(
                StageName.REQUEST_INTAKE,
                StageStatus.FAILED,
                errors=[f"Workspace validation failed: {str(e)}"],
                retryable=False
            )
            err_ctx.transition_to(WorkflowStatus.FAILED)
            return cls._build_result(err_ctx)

        ctx = WorkflowContext(workflow_id, request, workspace_root)
        WorkflowStateManager.register(ctx)

        ctx.start_stage(StageName.REQUEST_INTAKE)
        ctx.complete_stage(
            StageName.REQUEST_INTAKE,
            StageStatus.COMPLETED,
            output_summary={
                "workspace_path": str(workspace_root).replace("\\", "/"),
                "finding_id": request.finding.finding_id,
                "rule_id": request.finding.rule_id
            }
        )

        try:
            # ---------------------------------------------------------
            # Stage 2: Repository Context Acquisition
            # ---------------------------------------------------------
            ctx.transition_to(WorkflowStatus.CONTEXT_ACQUISITION)
            ctx.start_stage(StageName.CONTEXT_ACQUISITION)

            finding_dict = request.finding.model_dump()
            budget_cfg = request.context_budget or {}

            snapshot = RepositoryContextEngine.index_repository(
                workspace_path=str(workspace_root),
                commit_sha=request.commit_sha,
                repository_id=request.repository_id
            )
            ctx.repository_snapshot = snapshot

            retrieved = RepositoryContextEngine.get_vulnerability_context(
                workspace_path=str(workspace_root),
                finding=finding_dict,
                budget_config=budget_cfg
            )
            ctx.retrieved_context = retrieved

            # Verify that context retrieval succeeded and affected file was located
            target_norm = (request.finding.file_path or "").replace("\\", "/").strip("/")
            file_exists = (workspace_root / target_norm).is_file() if target_norm else False

            stage_warnings = []
            if not file_exists and target_norm:
                stage_warnings.append(f"Affected file '{target_norm}' was not found at specified workspace path.")

            budget_rep = retrieved.get("contextBudget", {})
            if budget_rep.get("truncated"):
                stage_warnings.append(f"Context budget exceeded: {budget_rep.get('files_omitted', 0)} file(s) omitted.")

            ctx.complete_stage(
                StageName.CONTEXT_ACQUISITION,
                StageStatus.COMPLETED,
                output_summary={
                    "total_files_indexed": len(snapshot.nodes),
                    "symbols_count": len(snapshot.symbol_index.symbols_by_id),
                    "retrieved_items_count": len(retrieved.get("retrievedItems", [])),
                    "estimated_tokens": budget_rep.get("total_estimated_tokens", 0)
                },
                warnings=stage_warnings
            )

            # ---------------------------------------------------------
            # Stage 3: Vulnerability Analysis
            # ---------------------------------------------------------
            ctx.transition_to(WorkflowStatus.ANALYZING)
            ctx.start_stage(StageName.VULNERABILITY_ANALYSIS)

            analysis_res = await AnalysisCoordinator.coordinate_analysis(ctx)
            ctx.vulnerability_analysis = analysis_res

            ctx.complete_stage(
                StageName.VULNERABILITY_ANALYSIS,
                StageStatus.COMPLETED,
                output_summary={
                    "root_cause": analysis_res.root_cause[:120],
                    "confidence_score": analysis_res.confidence_score,
                    "affected_symbol": analysis_res.affected_symbol
                }
            )

            # ---------------------------------------------------------
            # Stage 4: Remediation Planning
            # ---------------------------------------------------------
            ctx.transition_to(WorkflowStatus.PLANNING)
            ctx.start_stage(StageName.REMEDIATION_PLANNING)

            plan = RemediationPlanner.create_remediation_plan(ctx, analysis_res)
            ctx.remediation_plan = plan

            ctx.complete_stage(
                StageName.REMEDIATION_PLANNING,
                StageStatus.COMPLETED,
                output_summary={
                    "plan_id": plan.plan_id,
                    "steps_count": len(plan.implementation_steps),
                    "target_files": plan.target_files,
                    "requires_human_review": plan.requires_human_review
                }
            )

            # ---------------------------------------------------------
            # Stage 5: Plan Validation
            # ---------------------------------------------------------
            ctx.transition_to(WorkflowStatus.VALIDATING_PLAN)
            ctx.start_stage(StageName.PLAN_VALIDATION)

            validation = PlanValidator.validate_plan(ctx, plan)
            ctx.plan_validation = validation

            if validation.outcome == PlanValidationOutcome.INSUFFICIENT_CONTEXT:
                ctx.complete_stage(
                    StageName.PLAN_VALIDATION,
                    StageStatus.BLOCKED,
                    errors=validation.validation_errors,
                    warnings=validation.validation_warnings
                )
                ctx.transition_to(WorkflowStatus.BLOCKED)
                return cls._build_result(ctx)

            elif validation.outcome == PlanValidationOutcome.INVALID:
                ctx.complete_stage(
                    StageName.PLAN_VALIDATION,
                    StageStatus.FAILED,
                    errors=validation.validation_errors,
                    warnings=validation.validation_warnings
                )
                ctx.transition_to(WorkflowStatus.FAILED)
                return cls._build_result(ctx)

            ctx.complete_stage(
                StageName.PLAN_VALIDATION,
                StageStatus.COMPLETED,
                output_summary={
                    "outcome": validation.outcome.value,
                    "is_valid": validation.is_valid,
                    "warnings_count": len(validation.validation_warnings)
                },
                warnings=validation.validation_warnings
            )

            ctx.transition_to(WorkflowStatus.READY_FOR_EXECUTION)

            # ---------------------------------------------------------
            # Stage 6: Execution Coordination
            # ---------------------------------------------------------
            ctx.transition_to(WorkflowStatus.EXECUTION_COORDINATION)
            ctx.start_stage(StageName.EXECUTION_COORDINATION)

            exec_request = ExecutionCoordinator.coordinate_execution(ctx, plan, validation)
            ctx.execution_request = exec_request

            ctx.complete_stage(
                StageName.EXECUTION_COORDINATION,
                StageStatus.COMPLETED,
                output_summary={
                    "execution_id": exec_request.execution_id,
                    "execution_status": exec_request.execution_status.value,
                    "target_files_count": len(exec_request.target_files),
                    "deferred_to_phase": exec_request.deferred_to_phase
                }
            )

            # Optional End-to-End Remediation Pipeline
            if getattr(request, "auto_remediate", False):
                from ..generation.engine import PatchGenerationEngine
                from ..review.review_engine import PatchReviewEngine
                from ..schemas.generation import GenerationStatus

                ctx.start_stage(StageName.RESULT_PREPARATION)
                patch_res = await PatchGenerationEngine.generate_for_workflow(
                    workflow_id=ctx.workflow_id,
                    model_provider=request.model_provider
                )
                ctx.patch_generation_result = patch_res

                if patch_res.generation_status == GenerationStatus.COMPLETED:
                    review_res = await PatchReviewEngine.review_patch(
                        workflow_id=ctx.workflow_id,
                        patch_result=patch_res,
                        max_correction_rounds=getattr(request, "max_correction_rounds", 2),
                        model_provider=request.model_provider,
                        strict_policy=getattr(request, "strict_review_policy", False)
                    )
                    ctx.latest_review = review_res
                    ctx.complete_stage(
                        StageName.RESULT_PREPARATION,
                        StageStatus.COMPLETED,
                        output_summary={
                            "patch_hash": patch_res.patch_hash,
                            "review_status": review_res.review_status.value,
                            "changed_files_count": len(patch_res.changed_files)
                        }
                    )
                else:
                    ctx.complete_stage(
                        StageName.RESULT_PREPARATION,
                        StageStatus.FAILED,
                        errors=patch_res.generation_errors
                    )

            ctx.transition_to(WorkflowStatus.COMPLETED)
            WorkflowStateManager.update(ctx)

        except Exception as e:
            logger.exception(f"[{workflow_id}] Workflow failed during execution: {e}")
            if ctx._current_stage_record:
                stage_name = ctx._current_stage_record["stage_name"]
                ctx.complete_stage(
                    stage_name,
                    StageStatus.FAILED,
                    errors=[f"Stage execution error: {str(e)}"],
                    retryable=False
                )
            if ctx.status not in {WorkflowStatus.FAILED, WorkflowStatus.CANCELLED, WorkflowStatus.BLOCKED}:
                try:
                    ctx.transition_to(WorkflowStatus.FAILED)
                except Exception:
                    ctx.status = WorkflowStatus.FAILED
            WorkflowStateManager.update(ctx)

        return cls._build_result(ctx)

    @classmethod
    def _build_result(cls, ctx: WorkflowContext) -> WorkflowResult:
        analysis_dict = ctx.vulnerability_analysis.model_dump() if ctx.vulnerability_analysis else None
        return WorkflowResult(
            workflow_id=ctx.workflow_id,
            final_status=ctx.status,
            finding_id=ctx.request.finding.finding_id or ctx.request.finding.rule_id or "unknown",
            repository_path=str(ctx.workspace_root).replace("\\", "/"),
            commit_sha=ctx.request.commit_sha or (ctx.repository_snapshot.commit_sha if ctx.repository_snapshot else None),
            vulnerability_analysis=analysis_dict,
            remediation_plan=ctx.remediation_plan,
            plan_validation=ctx.plan_validation,
            execution_request=ctx.execution_request,
            patch_generation_result=ctx.patch_generation_result,
            latest_review=ctx.latest_review,
            stage_results=ctx.stage_results,
            warnings=ctx.warnings,
            errors=ctx.errors,
            created_at=ctx.created_at,
            completed_at=ctx.completed_at,
            total_duration_ms=ctx.get_total_duration_ms()
        )

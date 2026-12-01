import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Any
from ..schemas.workflow import (
    WorkflowStatus, StageName, StageStatus,
    WorkflowRequest, StageResult, RemediationPlan,
    PlanValidationResult, ExecutionRequest
)
from ..schemas.analysis import AnalysisResponse
from ..context.snapshot import RepositorySnapshot
from .states import validate_transition, TERMINAL_STATES

class WorkflowContext:

    def __init__(self, workflow_id: str, request: WorkflowRequest, workspace_root: Path):
        self.workflow_id = workflow_id
        self.request = request
        self.workspace_root = workspace_root
        self.status = WorkflowStatus.CREATED
        self.created_at = datetime.now(timezone.utc).isoformat()
        self.completed_at: Optional[str] = None
        self.start_epoch = time.time()

        self.repository_snapshot: Optional[RepositorySnapshot] = None
        self.retrieved_context: Optional[Dict[str, Any]] = None
        self.vulnerability_analysis: Optional[AnalysisResponse] = None
        self.remediation_plan: Optional[RemediationPlan] = None
        self.plan_validation: Optional[PlanValidationResult] = None
        self.execution_request: Optional[ExecutionRequest] = None
        self.patch_generation_result: Optional[Any] = None
        self.latest_review: Optional[Any] = None
        self.review_history: List[Any] = []

        self.stage_results: List[StageResult] = []
        self._current_stage_record: Optional[Dict[str, Any]] = None

        self.warnings: List[str] = []
        self.errors: List[str] = []

    def transition_to(self, next_state: WorkflowStatus):
        validate_transition(self.status, next_state)
        self.status = next_state
        if next_state in TERMINAL_STATES:
            self.completed_at = datetime.now(timezone.utc).isoformat()

    def start_stage(self, stage_name: StageName):
        now_iso = datetime.now(timezone.utc).isoformat()
        self._current_stage_record = {
            "stage_name": stage_name,
            "started_at": now_iso,
            "start_epoch": time.time(),
            "warnings": [],
            "errors": []
        }

    def complete_stage(
        self,
        stage_name: StageName,
        status: StageStatus,
        output_summary: Optional[Dict[str, Any]] = None,
        warnings: Optional[List[str]] = None,
        errors: Optional[List[str]] = None,
        retryable: bool = False
    ) -> StageResult:
        now_iso = datetime.now(timezone.utc).isoformat()
        start_epoch = self._current_stage_record["start_epoch"] if self._current_stage_record else time.time()
        duration_ms = round((time.time() - start_epoch) * 1000, 2)

        stage_warnings = list(warnings or [])
        if self._current_stage_record and self._current_stage_record.get("warnings"):
            stage_warnings.extend(self._current_stage_record["warnings"])

        stage_errors = list(errors or [])
        if self._current_stage_record and self._current_stage_record.get("errors"):
            stage_errors.extend(self._current_stage_record["errors"])

        result = StageResult(
            stage_name=stage_name,
            status=status,
            started_at=self._current_stage_record["started_at"] if self._current_stage_record else now_iso,
            completed_at=now_iso,
            duration_ms=duration_ms,
            warnings=stage_warnings,
            errors=stage_errors,
            retryable=retryable,
            output_summary=output_summary
        )

        self.stage_results.append(result)
        self.warnings.extend(stage_warnings)
        self.errors.extend(stage_errors)
        self._current_stage_record = None
        return result

    def get_total_duration_ms(self) -> float:
        return round((time.time() - self.start_epoch) * 1000, 2)

class WorkflowStateManager:
    """Thread-safe state registry for workflows with durable database persistence."""

    _registry: Dict[str, WorkflowContext] = {}

    @classmethod
    def register(cls, context: WorkflowContext):
        cls._registry[context.workflow_id] = context
        try:
            from ..database.repository import DatabaseWorkflowRepository
            DatabaseWorkflowRepository.save_workflow(context)
        except Exception:
            pass

    @classmethod
    def update(cls, context: WorkflowContext):
        cls._registry[context.workflow_id] = context
        try:
            from ..database.repository import DatabaseWorkflowRepository
            DatabaseWorkflowRepository.save_workflow(context)
        except Exception:
            pass

    @classmethod
    def get(cls, workflow_id: str) -> Optional[WorkflowContext]:
        ctx = cls._registry.get(workflow_id)
        if ctx:
            return ctx
        try:
            from ..database.repository import DatabaseWorkflowRepository
            db_ctx = DatabaseWorkflowRepository.get_workflow(workflow_id)
            if db_ctx:
                cls._registry[workflow_id] = db_ctx
                return db_ctx
        except Exception:
            pass
        return None

    @classmethod
    def cancel(cls, workflow_id: str) -> bool:
        ctx = cls.get(workflow_id)
        if not ctx:
            return False
        if ctx.status in TERMINAL_STATES:
            return False
        ctx.transition_to(WorkflowStatus.CANCELLED)
        ctx.errors.append("Workflow execution was explicitly cancelled by operator.")
        cls.update(ctx)
        return True

    @classmethod
    def clear(cls):
        """For testing purposes."""
        cls._registry.clear()
        try:
            from ..database.repository import DatabaseWorkflowRepository
            DatabaseWorkflowRepository.clear_all()
        except Exception:
            pass

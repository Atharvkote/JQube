import pytest
from pathlib import Path
from app.workflow.states import (
    WorkflowStatus, can_transition, validate_transition,
    InvalidStateTransitionError, TERMINAL_STATES
)
from app.workflow.context import WorkflowContext, WorkflowStateManager
from app.schemas.workflow import WorkflowRequest, StageName, StageStatus
from app.schemas.analysis import FindingContext

@pytest.fixture
def dummy_request():
    return WorkflowRequest(
        workspace_path="C:/Project",
        finding=FindingContext(
            finding_id="find-01",
            rule_id="sqli.rule",
            title="SQL Injection",
            file_path="src/Repo.java"
        )
    )

def test_legal_state_transitions(dummy_request):
    ctx = WorkflowContext("wf-test-1", dummy_request, Path("C:/Project"))
    assert ctx.status == WorkflowStatus.CREATED

    # Step through legal transitions
    ctx.transition_to(WorkflowStatus.CONTEXT_ACQUISITION)
    assert ctx.status == WorkflowStatus.CONTEXT_ACQUISITION

    ctx.transition_to(WorkflowStatus.ANALYZING)
    assert ctx.status == WorkflowStatus.ANALYZING

    ctx.transition_to(WorkflowStatus.PLANNING)
    assert ctx.status == WorkflowStatus.PLANNING

    ctx.transition_to(WorkflowStatus.VALIDATING_PLAN)
    assert ctx.status == WorkflowStatus.VALIDATING_PLAN

    ctx.transition_to(WorkflowStatus.READY_FOR_EXECUTION)
    assert ctx.status == WorkflowStatus.READY_FOR_EXECUTION

    ctx.transition_to(WorkflowStatus.EXECUTION_COORDINATION)
    assert ctx.status == WorkflowStatus.EXECUTION_COORDINATION

    ctx.transition_to(WorkflowStatus.COMPLETED)
    assert ctx.status == WorkflowStatus.COMPLETED
    assert ctx.completed_at is not None

def test_illegal_state_transitions(dummy_request):
    ctx = WorkflowContext("wf-test-2", dummy_request, Path("C:/Project"))

    # Cannot skip directly from CREATED to COMPLETED
    with pytest.raises(InvalidStateTransitionError, match="Illegal workflow state transition"):
        ctx.transition_to(WorkflowStatus.COMPLETED)

    # Cannot transition from CREATED to READY_FOR_EXECUTION
    with pytest.raises(InvalidStateTransitionError):
        ctx.transition_to(WorkflowStatus.READY_FOR_EXECUTION)

def test_terminal_states_cannot_transition(dummy_request):
    for terminal in TERMINAL_STATES:
        ctx = WorkflowContext("wf-term", dummy_request, Path("C:/Project"))
        ctx.status = terminal
        for other in WorkflowStatus:
            with pytest.raises(InvalidStateTransitionError):
                ctx.transition_to(other)

def test_stage_result_tracking(dummy_request):
    ctx = WorkflowContext("wf-stage-test", dummy_request, Path("C:/Project"))

    ctx.start_stage(StageName.REQUEST_INTAKE)
    res = ctx.complete_stage(
        StageName.REQUEST_INTAKE,
        StageStatus.COMPLETED,
        output_summary={"parsed": True},
        warnings=["Non-blocking warning"]
    )

    assert res.stage_name == StageName.REQUEST_INTAKE
    assert res.status == StageStatus.COMPLETED
    assert res.started_at is not None
    assert res.completed_at is not None
    assert res.duration_ms is not None
    assert res.duration_ms >= 0.0
    assert "Non-blocking warning" in res.warnings
    assert len(ctx.stage_results) == 1

def test_workflow_cancellation(dummy_request):
    WorkflowStateManager.clear()
    ctx = WorkflowContext("wf-cancel-test", dummy_request, Path("C:/Project"))
    WorkflowStateManager.register(ctx)

    ctx.transition_to(WorkflowStatus.CONTEXT_ACQUISITION)

    cancelled = WorkflowStateManager.cancel("wf-cancel-test")
    assert cancelled is True
    assert ctx.status == WorkflowStatus.CANCELLED
    assert ctx.completed_at is not None

    # Cannot cancel already cancelled/terminal workflow
    second_cancel = WorkflowStateManager.cancel("wf-cancel-test")
    assert second_cancel is False

import pytest
from pathlib import Path
from app.workflow.execution_coordinator import ExecutionCoordinator
from app.workflow.context import WorkflowContext
from app.schemas.workflow import (
    WorkflowRequest, RemediationPlan, ImplementationStep,
    OperationType, ExecutionStatus, PlanValidationResult,
    PlanValidationOutcome
)
from app.schemas.analysis import FindingContext

@pytest.fixture
def execution_dummy_context():
    req = WorkflowRequest(
        workspace_path="C:/Project",
        finding=FindingContext(finding_id="f-exec-1", title="SQLi"),
        commit_sha="abcdef1234567890abcdef1234567890abcdef12"
    )
    return WorkflowContext("wf-exec-01", req, Path("C:/Project"))

def test_execution_coordination_ready_on_valid_plan(execution_dummy_context):
    plan = RemediationPlan(
        plan_id="plan-exec-1",
        workflow_id="wf-exec-01",
        finding_id="f-exec-1",
        objective="Fix",
        root_cause_summary="Root cause",
        proposed_strategy="Fix",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Refactor",
                target_file="src/Service.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                rationale="Fix",
                expected_change="Change",
                risk_level="LOW"
            )
        ],
        target_files=["src/Service.java"],
        regression_test_strategy="None",
        expected_behavior="Fix",
        confidence=0.98,
        requires_human_review=False
    )

    val = PlanValidationResult(
        outcome=PlanValidationOutcome.VALID,
        is_valid=True,
        validation_errors=[],
        validation_warnings=[],
        validated_at="2026-11-15T00:00:00Z"
    )

    exec_req = ExecutionCoordinator.coordinate_execution(execution_dummy_context, plan, val)

    assert exec_req.execution_status == ExecutionStatus.READY
    assert exec_req.workflow_id == "wf-exec-01"
    assert exec_req.plan_id == "plan-exec-1"
    assert exec_req.base_commit_sha == "abcdef1234567890abcdef1234567890abcdef12"
    assert exec_req.deferred_to_phase == "Phase 3 (Patch Generation Engine)"
    assert exec_req.requires_human_approval is False

def test_execution_coordination_blocked_on_invalid_plan(execution_dummy_context):
    plan = RemediationPlan(
        plan_id="plan-exec-2",
        workflow_id="wf-exec-01",
        finding_id="f-exec-1",
        objective="Fix",
        root_cause_summary="Root cause",
        proposed_strategy="Fix",
        implementation_steps=[],
        target_files=["src/Missing.java"],
        regression_test_strategy="None",
        expected_behavior="Fix",
        confidence=0.5
    )

    val = PlanValidationResult(
        outcome=PlanValidationOutcome.INVALID,
        is_valid=False,
        validation_errors=["Target file does not exist"],
        validation_warnings=[],
        validated_at="2026-11-15T00:00:00Z"
    )

    exec_req = ExecutionCoordinator.coordinate_execution(execution_dummy_context, plan, val)

    assert exec_req.execution_status == ExecutionStatus.BLOCKED
    assert "blocked due to plan validation errors" in exec_req.readiness_notes
    assert exec_req.requires_human_approval is True

import pytest
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app
from app.workflow.context import WorkflowContext, WorkflowStateManager
from app.verification.feedback_store import FeedbackStore
from app.schemas.workflow import (
    WorkflowRequest, ExecutionRequest, ImplementationStep, OperationType,
    ExecutionStatus, RemediationPlan
)
from app.schemas.analysis import FindingContext
from app.schemas.generation import PatchGenerationResult, GenerationStatus
from app.schemas.verification_feedback import (
    VerificationFeedback, FeedbackCategory, VerificationStatus,
    FailureContext, RemediationState
)

client = TestClient(app)

@pytest.fixture
def api_workflow(tmp_path: Path):
    WorkflowStateManager.clear()
    FeedbackStore.clear()

    finding = FindingContext(
        finding_id="find-api-01",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/Service.java"
    )
    req = WorkflowRequest(
        workspace_path=str(tmp_path),
        finding=finding,
        commit_sha="commit-sha-01",
        model_provider="heuristic"
    )
    ctx = WorkflowContext("wf-api-test", req, tmp_path)
    ctx.base_commit_sha = "commit-sha-01"

    ctx.execution_request = ExecutionRequest(
        execution_id="exec-api-01",
        workflow_id="wf-api-test",
        plan_id="plan-api-01",
        repository_root=str(tmp_path),
        target_files=["src/main/java/Service.java"],
        execution_status=ExecutionStatus.READY,
        readiness_notes="Ready",
        implementation_steps=[
            ImplementationStep(
                step_id="step-api-1",
                description="Fix SQLi",
                target_file="src/main/java/Service.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                target_symbol="run",
                expected_change="Parameterize query",
                rationale="Security"
            )
        ]
    )

    ctx.remediation_plan = RemediationPlan(
        plan_id="plan-api-01",
        workflow_id="wf-api-test",
        finding_id="find-api-01",
        objective="Fix SQLi",
        root_cause_summary="SQL concatenation",
        proposed_strategy="PreparedStatement",
        implementation_steps=ctx.execution_request.implementation_steps,
        target_files=["src/main/java/Service.java"],
        expected_behavior="Safe"
    )

    ctx.patch_generation_result = PatchGenerationResult(
        generation_id="gen-api-01",
        workflow_id="wf-api-test",
        execution_id="exec-api-01",
        finding_id="find-api-01",
        base_commit_sha="commit-sha-01",
        generation_status=GenerationStatus.COMPLETED,
        changed_files=["src/main/java/Service.java"],
        patch_hash="patch-hash-api-01",
        created_at="2026-11-15T00:00:00Z"
    )
    ctx.remediation_history = []
    WorkflowStateManager.register(ctx)
    return ctx

def test_api_submit_verification_feedback_success(api_workflow: WorkflowContext):
    payload = {
        "feedback_id": "fb-api-001",
        "idempotency_key": "idem-api-001",
        "workflow_id": "wf-api-test",
        "finding_id": "find-api-01",
        "generation_id": "gen-api-01",
        "patch_hash": "patch-hash-api-01",
        "base_commit_sha": "commit-sha-01",
        "verification_attempt_id": "v-att-api-01",
        "verification_status": "PASSED",
        "feedback_category": "VERIFICATION_PASSED",
        "summary": "Build, rescan, and verification passed.",
        "created_at": "2026-11-15T01:00:00Z"
    }

    res = client.post("/api/v1/workflows/wf-api-test/verification-feedback", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["workflow_id"] == "wf-api-test"
    assert data["remediation_status"] == "VERIFICATION_PASSED_REPORTED"
    assert data["action_taken"] == "VERIFICATION_CONFIRMED"
    assert data["blocking"] is False

def test_api_submit_verification_feedback_validation_error(api_workflow: WorkflowContext):
    payload = {
        "feedback_id": "fb-api-unsafe",
        "idempotency_key": "idem-api-unsafe",
        "workflow_id": "wf-api-test",
        "finding_id": "find-api-01",
        "generation_id": "gen-api-01",
        "patch_hash": "patch-hash-api-01",
        "base_commit_sha": "commit-sha-01",
        "verification_attempt_id": "v-att-api-02",
        "verification_status": "FAILED",
        "feedback_category": "BUILD_FAILURE",
        "summary": "Build error",
        "created_at": "2026-11-15T01:00:00Z",
        "affected_files": ["/etc/shadow"]
    }

    res = client.post("/api/v1/workflows/wf-api-test/verification-feedback", json=payload)
    assert res.status_code == 400
    assert "UNSAFE_PATH" in res.json()["detail"]

def test_api_submit_verification_feedback_workflow_not_found():
    payload = {
        "feedback_id": "fb-api-missing",
        "idempotency_key": "idem-api-missing",
        "workflow_id": "wf-nonexistent",
        "finding_id": "find-01",
        "generation_id": "gen-01",
        "patch_hash": "hash-01",
        "verification_attempt_id": "v-att-01",
        "verification_status": "FAILED",
        "feedback_category": "BUILD_FAILURE",
        "summary": "Missing",
        "created_at": "2026-11-15T01:00:00Z"
    }

    res = client.post("/api/v1/workflows/wf-nonexistent/verification-feedback", json=payload)
    assert res.status_code == 404
    assert "not found" in res.json()["detail"].lower()

def test_api_get_remediation_status(api_workflow: WorkflowContext):
    res = client.get("/api/v1/workflows/wf-api-test/remediation-status")
    assert res.status_code == 200
    data = res.json()
    assert data["workflow_id"] == "wf-api-test"
    assert data["current_generation_id"] == "gen-api-01"
    assert data["current_patch_hash"] == "patch-hash-api-01"
    assert data["attempts_used"] == 0
    assert data["max_attempts"] == 3
    assert data["is_terminal"] is False

def test_api_get_remediation_status_not_found():
    res = client.get("/api/v1/workflows/wf-nonexistent/remediation-status")
    assert res.status_code == 404

def test_api_get_remediation_history(api_workflow: WorkflowContext):
    res = client.get("/api/v1/workflows/wf-api-test/remediation-history")
    assert res.status_code == 200
    data = res.json()
    assert data["workflow_id"] == "wf-api-test"
    assert data["attempts_used"] == 0
    assert data["attempts"] == []

def test_api_get_remediation_history_not_found():
    res = client.get("/api/v1/workflows/wf-nonexistent/remediation-history")
    assert res.status_code == 404

def test_api_cancel_remediation(api_workflow: WorkflowContext):
    res = client.post("/api/v1/workflows/wf-api-test/cancel-remediation")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "CANCELLED"
    assert "cancelled successfully" in data["message"].lower()

    # Second cancellation attempt returns 400
    res2 = client.post("/api/v1/workflows/wf-api-test/cancel-remediation")
    assert res2.status_code == 400

def test_api_cancel_remediation_not_found():
    res = client.post("/api/v1/workflows/wf-nonexistent/cancel-remediation")
    assert res.status_code == 404

import pytest
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.workflow.context import WorkflowStateManager, WorkflowContext
from app.schemas.workflow import (
    WorkflowRequest, WorkflowStatus, ExecutionRequest,
    ExecutionStatus, ImplementationStep, OperationType, RemediationPlan
)
from app.schemas.analysis import FindingContext

client = TestClient(app)

@pytest.fixture
def api_test_workflow(tmp_path: Path):
    src = tmp_path / "src" / "Main.java"
    src.parent.mkdir(parents=True)
    src.write_text("""package net.jqube;

import java.sql.Connection;
import java.sql.Statement;

public class Main {
    private Connection connection;

    public void run() throws Exception {
        String sql = "SELECT * FROM users WHERE name = " + input;
        Statement stmt = connection.createStatement();
        stmt.executeQuery(sql);
    }
}
""", encoding="utf-8")

    finding = FindingContext(
        finding_id="find-api",
        rule_id="java.sql.sqli",
        title="SQLi",
        severity="HIGH",
        file_path="src/Main.java"
    )
    req = WorkflowRequest(workspace_path=str(tmp_path), finding=finding, model_provider="heuristic")
    ctx = WorkflowContext("wf-api-test", req, tmp_path)

    steps = [
        ImplementationStep(
            step_id="step-1",
            description="Fix run method",
            target_file="src/Main.java",
            target_symbol="run",
            operation_type=OperationType.MODIFY_EXISTING_METHOD,
            rationale="Fix SQLi",
            expected_change="Parameterize"
        )
    ]
    ctx.remediation_plan = RemediationPlan(
        plan_id="plan-api",
        workflow_id="wf-api-test",
        finding_id="find-api",
        objective="Fix SQLi",
        root_cause_summary="SQLi",
        proposed_strategy="PreparedStatement",
        implementation_steps=steps,
        target_files=["src/Main.java"],
        expected_behavior="Secure"
    )
    ctx.execution_request = ExecutionRequest(
        execution_id="exec-api",
        workflow_id="wf-api-test",
        plan_id="plan-api",
        repository_root=str(tmp_path),
        target_files=["src/Main.java"],
        implementation_steps=steps,
        execution_status=ExecutionStatus.READY,
        readiness_notes="Ready for dispatch"
    )
    ctx.status = WorkflowStatus.READY_FOR_EXECUTION
    WorkflowStateManager.register(ctx)
    return ctx

def test_api_generate_patch_success(api_test_workflow):
    res = client.post(f"/api/v1/workflows/{api_test_workflow.workflow_id}/generate-patch", json={
        "max_retries": 2,
        "model_provider": "heuristic"
    })
    assert res.status_code == 200
    data = res.json()
    assert data["generation_status"] == "COMPLETED"
    assert data["workflow_id"] == api_test_workflow.workflow_id
    assert data["total_files_changed"] >= 1
    assert data["patch_hash"] != ""

def test_api_generate_patch_not_found():
    res = client.post("/api/v1/workflows/non-existent-wf/generate-patch", json={})
    assert res.status_code == 404
    assert "not found" in res.json()["detail"].lower()

def test_api_generate_patch_blocked_workflow(tmp_path: Path):
    finding = FindingContext(
        finding_id="find-block",
        rule_id="java.sql.sqli",
        title="SQLi",
        severity="HIGH",
        file_path="src/Main.java"
    )
    req = WorkflowRequest(workspace_path=str(tmp_path), finding=finding)
    ctx = WorkflowContext("wf-blocked", req, tmp_path)
    ctx.status = WorkflowStatus.BLOCKED
    ctx.execution_request = ExecutionRequest(
        execution_id="exec-block",
        workflow_id="wf-blocked",
        plan_id="plan-block",
        repository_root=str(tmp_path),
        target_files=["src/Main.java"],
        implementation_steps=[],
        execution_status=ExecutionStatus.BLOCKED,
        readiness_notes="Plan validation failed"
    )
    WorkflowStateManager.register(ctx)

    res = client.post(f"/api/v1/workflows/{ctx.workflow_id}/generate-patch", json={})
    assert res.status_code == 400
    assert "blocked" in res.json()["detail"].lower()

import pytest
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.workflow.context import WorkflowStateManager, WorkflowContext
from app.schemas.workflow import (
    WorkflowRequest, WorkflowStatus, ExecutionRequest,
    ExecutionStatus, ImplementationStep, OperationType, RemediationPlan
)
from app.schemas.generation import (
    PatchGenerationResult, GeneratedFileChange, GenerationStatus, ChangeStrategy
)
from app.schemas.analysis import FindingContext

client = TestClient(app)

@pytest.fixture
def workflow_with_patch(tmp_path: Path):
    finding = FindingContext(
        finding_id="find-api-rev",
        rule_id="java.sql.sqli",
        title="SQLi",
        severity="HIGH",
        file_path="src/main/java/net/jqube/Service.java"
    )
    req = WorkflowRequest(workspace_path=str(tmp_path), finding=finding, model_provider="heuristic")
    ctx = WorkflowContext("wf-api-rev", req, tmp_path)

    clean_code = (
        "package net.jqube;\n"
        "import java.sql.Connection;\n"
        "import java.sql.PreparedStatement;\n"
        "import java.sql.ResultSet;\n"
        "public class Service {\n"
        "    private Connection conn;\n"
        "    public void run(String val) throws Exception {\n"
        "        try (PreparedStatement pstmt = conn.prepareStatement(\"SELECT * FROM users WHERE v = ?\")) {\n"
        "            pstmt.setString(1, val);\n"
        "            try (ResultSet rs = pstmt.executeQuery()) {}\n"
        "        }\n"
        "    }\n"
        "}\n"
    )
    test_code = (
        "package net.jqube;\n"
        "import org.junit.jupiter.api.Test;\n"
        "import org.junit.jupiter.api.Assertions;\n"
        "public class ServiceTest {\n"
        "    @Test\n"
        "    public void testRun() {\n"
        "        Assertions.assertDoesNotThrow(() -> {\n"
        "            Service s = new Service();\n"
        "            s.run(\"' OR 1=1 --\");\n"
        "        });\n"
        "    }\n"
        "}\n"
    )

    ctx.patch_generation_result = PatchGenerationResult(
        generation_id="gen-api-rev",
        workflow_id="wf-api-rev",
        execution_id="exec-api-rev",
        finding_id="find-api-rev",
        generation_status=GenerationStatus.COMPLETED,
        generated_file_changes=[
            GeneratedFileChange(
                change_id="c1", implementation_step_id="step-1",
                file_path="src/main/java/net/jqube/Service.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                change_strategy=ChangeStrategy.METHOD_MODIFICATION,
                generated_content=clean_code, generated_content_hash="h1",
                unified_diff="--- a\n+++ b", target_symbol="run",
                rationale="Clean", preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            ),
            GeneratedFileChange(
                change_id="c2", implementation_step_id="step-2",
                file_path="src/test/java/net/jqube/ServiceTest.java",
                operation_type=OperationType.ADD_REGRESSION_TEST,
                change_strategy=ChangeStrategy.TEST_CREATION,
                generated_content=test_code, generated_content_hash="h2",
                unified_diff="--- a\n+++ b", target_symbol="testRun",
                rationale="Test", preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            )
        ],
        patch_hash="patch-api-hash",
        created_at="now"
    )
    ctx.remediation_plan = RemediationPlan(
        plan_id="plan-api-rev", workflow_id="wf-api-rev", finding_id="find-api-rev",
        objective="Fix", root_cause_summary="SQLi", proposed_strategy="PreparedStatement",
        implementation_steps=[], target_files=["src/main/java/net/jqube/Service.java"],
        expected_behavior="Secure"
    )
    ctx.execution_request = ExecutionRequest(
        execution_id="exec-api-rev", workflow_id="wf-api-rev", plan_id="plan-api-rev",
        repository_root=str(tmp_path), target_files=["src/main/java/net/jqube/Service.java"],
        implementation_steps=[], execution_status=ExecutionStatus.READY, readiness_notes="Ready"
    )
    ctx.status = WorkflowStatus.COMPLETED
    WorkflowStateManager.register(ctx)
    return ctx

def test_api_review_patch_success(workflow_with_patch):
    res = client.post(f"/api/v1/workflows/{workflow_with_patch.workflow_id}/review-patch", json={
        "max_correction_rounds": 2
    })
    assert res.status_code == 200
    data = res.json()
    assert data["review_status"] == "APPROVED_FOR_VERIFICATION"
    assert len(data["reviewer_results"]) == 5
    assert data["patch_hash"] == "patch-api-hash"

def test_api_get_workflow_reviews(workflow_with_patch):
    # Review first
    client.post(f"/api/v1/workflows/{workflow_with_patch.workflow_id}/review-patch", json={})

    # Retrieve history
    res = client.get(f"/api/v1/workflows/{workflow_with_patch.workflow_id}/reviews")
    assert res.status_code == 200
    data = res.json()
    assert data["workflow_id"] == workflow_with_patch.workflow_id
    assert data["total_reviews"] >= 1
    assert data["latest_review"] is not None

def test_api_review_patch_not_found():
    res = client.post("/api/v1/workflows/unknown-wf-id/review-patch", json={})
    assert res.status_code == 404
    assert "not found" in res.json()["detail"].lower()

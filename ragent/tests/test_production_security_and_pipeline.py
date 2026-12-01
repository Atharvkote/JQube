import pytest
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.context.security import WorkspaceSecurity, SecurityError
from app.workflow.plan_validator import PlanValidator
from app.workflow.context import WorkflowContext, WorkflowStateManager
from app.generation.validator import GenerationValidator
from app.schemas.workflow import (
    WorkflowRequest, RemediationPlan, ImplementationStep,
    OperationType, PlanValidationOutcome, WorkflowStatus
)
from app.schemas.analysis import FindingContext
from app.schemas.generation import FileGenerationTask, ChangeStrategy
from app.schemas.review import PatchReviewStatus

client = TestClient(app)

def test_prefix_confusion_path_rejection(tmp_path: Path):
    allowed_dir = tmp_path / "allowed_repo"
    allowed_dir.mkdir(parents=True, exist_ok=True)
    evil_path = tmp_path / "allowed_repo-evil"
    evil_path.mkdir(parents=True, exist_ok=True)

    orig_roots = settings.allowed_workspace_roots
    try:
        settings.allowed_workspace_roots = [str(allowed_dir)]
        
        # Valid workspace should pass
        valid_res = WorkspaceSecurity.validate_workspace_root(str(allowed_dir))
        assert valid_res == allowed_dir.resolve()

        # Prefix confusion candidate 'allowed_repo-evil' must be rejected
        with pytest.raises(SecurityError) as exc:
            WorkspaceSecurity.validate_workspace_root(str(evil_path))
        assert "outside authorized workspace boundaries" in str(exc.value).lower()
    finally:
        settings.allowed_workspace_roots = orig_roots

def test_api_key_authentication_enforcement():
    # Save original key
    original_key = settings.ragent_api_key
    try:
        # Enable API key authentication
        settings.ragent_api_key = "test-secret-api-key-1234"

        # Request without API key should be rejected with 401
        res_unauth = client.get("/api/v1/providers")
        assert res_unauth.status_code == 401
        assert "Invalid, missing, or unauthorized API Key" in res_unauth.json()["detail"]

        # Request with invalid API key should be rejected with 401
        res_invalid = client.get("/api/v1/providers", headers={"X-API-Key": "wrong-key"})
        assert res_invalid.status_code == 401

        # Request with valid X-API-Key should succeed
        res_valid_header = client.get("/api/v1/providers", headers={"X-API-Key": "test-secret-api-key-1234"})
        assert res_valid_header.status_code == 200

        # Request with valid Bearer token should succeed
        res_valid_bearer = client.get("/api/v1/providers", headers={"Authorization": "Bearer test-secret-api-key-1234"})
        assert res_valid_bearer.status_code == 200

        # Public health endpoint should remain accessible without authentication
        res_health = client.get("/health")
        assert res_health.status_code == 200

    finally:
        settings.ragent_api_key = original_key

def test_plan_validator_detects_cycles(tmp_path: Path):
    f = tmp_path / "Service.java"
    f.write_text("public class Service {}", encoding="utf-8")

    finding = FindingContext(finding_id="f1", rule_id="rule", title="title", file_path="Service.java")
    req = WorkflowRequest(workspace_path=str(tmp_path), finding=finding)
    ctx = WorkflowContext("wf-cycle-1", req, tmp_path)
    ctx.retrieved_context = {"retrievedItems": [{"file_path": "Service.java"}]}

    # Plan with cyclic dependencies: step-1 -> step-2 -> step-1
    cyclic_plan = RemediationPlan(
        plan_id="p-cycle",
        workflow_id="wf-cycle-1",
        finding_id="f1",
        objective="Fix",
        root_cause_summary="rc",
        proposed_strategy="fix",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Step 1",
                target_file="Service.java",
                operation_type=OperationType.MODIFY_EXISTING_CLASS,
                rationale="r",
                expected_change="c",
                dependencies=["step-2"]
            ),
            ImplementationStep(
                step_id="step-2",
                description="Step 2",
                target_file="Service.java",
                operation_type=OperationType.MODIFY_EXISTING_CLASS,
                rationale="r",
                expected_change="c",
                dependencies=["step-1"]
            )
        ],
        target_files=["Service.java"],
        expected_behavior="Secure"
    )

    res = PlanValidator.validate_plan(ctx, cyclic_plan)
    assert res.outcome == PlanValidationOutcome.INVALID
    assert res.is_valid is False
    assert any("cyclic dependency detected" in err.lower() for err in res.validation_errors)

def test_plan_validator_detects_unknown_dependencies(tmp_path: Path):
    f = tmp_path / "Service.java"
    f.write_text("public class Service {}", encoding="utf-8")

    finding = FindingContext(finding_id="f1", rule_id="rule", title="title", file_path="Service.java")
    req = WorkflowRequest(workspace_path=str(tmp_path), finding=finding)
    ctx = WorkflowContext("wf-unknown-dep", req, tmp_path)
    ctx.retrieved_context = {"retrievedItems": [{"file_path": "Service.java"}]}

    plan = RemediationPlan(
        plan_id="p-unknown-dep",
        workflow_id="wf-unknown-dep",
        finding_id="f1",
        objective="Fix",
        root_cause_summary="rc",
        proposed_strategy="fix",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Step 1",
                target_file="Service.java",
                operation_type=OperationType.MODIFY_EXISTING_CLASS,
                rationale="r",
                expected_change="c",
                dependencies=["non-existent-step-99"]
            )
        ],
        target_files=["Service.java"],
        expected_behavior="Secure"
    )

    res = PlanValidator.validate_plan(ctx, plan)
    assert res.outcome == PlanValidationOutcome.INVALID
    assert any("unknown step" in err.lower() for err in res.validation_errors)

def test_patch_validator_catches_unsafe_antipatterns(tmp_path: Path):
    task = FileGenerationTask(
        task_id="t1",
        step_id="s1",
        file_path="Service.py",
        operation_type=OperationType.MODIFY_EXISTING_CLASS,
        change_strategy=ChangeStrategy.FULL_FILE_REWRITE,
        target_symbol=None,
        original_content="x = 1",
        original_content_hash="h1",
        dependencies=[],
        expected_outcome="Fix"
    )

    # 1. pickle.loads
    rep1 = GenerationValidator.validate_file_change(task, "import pickle\nobj = pickle.loads(data)", "", tmp_path)
    assert rep1.is_valid is False
    assert any("pickle.loads" in v.lower() for v in rep1.security_violations)

    # 2. os.system
    rep2 = GenerationValidator.validate_file_change(task, "import os\nos.system('echo dangerous')", "", tmp_path)
    assert rep2.is_valid is False
    assert any("os.system" in v.lower() for v in rep2.security_violations)

    # 3. subprocess shell=True
    rep3 = GenerationValidator.validate_file_change(task, "import subprocess\nsubprocess.Popen(cmd, shell=True)", "", tmp_path)
    assert rep3.is_valid is False
    assert any("shell=true" in v.lower() for v in rep3.security_violations)

    # 4. Weak hash MD5
    java_task = FileGenerationTask(
        task_id="t2", step_id="s2", file_path="Service.java",
        operation_type=OperationType.MODIFY_EXISTING_CLASS,
        change_strategy=ChangeStrategy.FULL_FILE_REWRITE, target_symbol=None,
        original_content="class S {}", original_content_hash="h2",
        dependencies=[], expected_outcome="Fix"
    )
    rep4 = GenerationValidator.validate_file_change(java_task, 'class S { void h() { MessageDigest.getInstance("MD5"); } }', "", tmp_path)
    assert rep4.is_valid is False
    assert any("weak cryptographic" in v.lower() for v in rep4.security_violations)

@pytest.mark.asyncio
async def test_end_to_end_remediation_pipeline(tmp_path: Path):
    WorkflowStateManager.clear()

    # Create dummy java repo
    src_dir = tmp_path / "src" / "main" / "java" / "net" / "jqube"
    src_dir.mkdir(parents=True)
    f = src_dir / "PaymentService.java"
    f.write_text("""package net.jqube;
import java.sql.Connection;
import java.sql.Statement;

public class PaymentService {
    private Connection conn;
    public void pay(String user) throws Exception {
        Statement stmt = conn.createStatement();
        String sql = "SELECT * FROM payments WHERE user = '" + user + "'";
        stmt.executeQuery(sql);
    }
}
""", encoding="utf-8")

    finding = FindingContext(
        finding_id="find-pipeline-sqli",
        rule_id="java.sql.sqli",
        title="SQL Injection in pay",
        severity="HIGH",
        file_path="src/main/java/net/jqube/PaymentService.java",
        line_number=8
    )

    req = {
        "workspace_path": str(tmp_path),
        "finding": finding.model_dump(),
        "workflow_id": "wf-full-pipeline-01",
        "model_provider": "heuristic",
        "auto_remediate": True
    }

    # Call /api/v1/workflows/remediation/pipeline
    response = client.post("/api/v1/workflows/remediation/pipeline", json=req)
    assert response.status_code == 200
    res_data = response.json()

    assert res_data["workflow_id"] == "wf-full-pipeline-01"
    assert res_data["final_status"] == "COMPLETED"
    assert res_data["patch_generation_result"] is not None
    assert res_data["patch_generation_result"]["generation_status"] == "COMPLETED"
    assert res_data["latest_review"] is not None
    assert res_data["latest_review"]["review_status"] in (
        PatchReviewStatus.APPROVED_FOR_VERIFICATION.value,
        PatchReviewStatus.APPROVED_WITH_WARNINGS.value
    )

    # Test Artifacts endpoint
    art_res = client.get("/api/v1/workflows/wf-full-pipeline-01/artifacts")
    assert art_res.status_code == 200
    art_data = art_res.json()
    assert art_data["workflow_id"] == "wf-full-pipeline-01"
    assert art_data["patch_generation_result"] is not None
    assert art_data["latest_review"] is not None

    # Test Audit Trail endpoint
    audit_res = client.get("/api/v1/workflows/wf-full-pipeline-01/audit-trail")
    assert audit_res.status_code == 200
    assert "audit_events" in audit_res.json()

import pytest
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.workflow.context import WorkflowStateManager

client = TestClient(app)

@pytest.fixture
def api_spring_fixture(tmp_path: Path):
    # Setup simple Java file
    src = tmp_path / "src" / "main" / "java"
    src.mkdir(parents=True)
    (src / "DemoService.java").write_text("""package net.jqube;
public class DemoService {
    public void execute(String sql) {}
}
""", encoding="utf-8")
    return tmp_path

def test_api_remediation_workflow_endpoint(api_spring_fixture: Path):
    payload = {
        "workspace_path": str(api_spring_fixture),
        "finding": {
            "finding_id": "find-api-01",
            "rule_id": "sql.injection",
            "title": "SQL Injection in execute",
            "severity": "HIGH",
            "file_path": "src/main/java/DemoService.java",
            "line_number": 3
        },
        "model_provider": "heuristic"
    }

    res = client.post("/api/v1/workflows/remediation", json=payload)
    assert res.status_code == 200
    data = res.json()

    assert data["final_status"] == "COMPLETED"
    assert data["finding_id"] == "find-api-01"
    assert data["vulnerability_analysis"] is not None
    assert data["remediation_plan"] is not None
    assert data["plan_validation"]["is_valid"] is True
    assert data["execution_request"]["execution_status"] == "READY"
    assert len(data["stage_results"]) >= 6

    # Verify workflow can be retrieved by ID
    wf_id = data["workflow_id"]
    get_res = client.get(f"/api/v1/workflows/{wf_id}")
    assert get_res.status_code == 200
    assert get_res.json()["workflow_id"] == wf_id

def test_api_workflow_not_found():
    res = client.get("/api/v1/workflows/wf-nonexistent-12345")
    assert res.status_code == 404
    assert "not found" in res.json()["detail"].lower()

def test_api_cancel_workflow(api_spring_fixture: Path):
    WorkflowStateManager.clear()
    payload = {
        "workspace_path": str(api_spring_fixture),
        "finding": {
            "finding_id": "find-api-cancel",
            "rule_id": "sql.injection",
            "title": "SQL Injection",
            "file_path": "src/main/java/DemoService.java"
        },
        "model_provider": "heuristic"
    }

    res = client.post("/api/v1/workflows/remediation", json=payload)
    wf_id = res.json()["workflow_id"]

    # Trying to cancel an already completed workflow returns 400
    cancel_res = client.post(f"/api/v1/workflows/{wf_id}/cancel")
    assert cancel_res.status_code == 400
    assert "terminal state" in cancel_res.json()["detail"].lower()

def test_api_cancel_nonexistent_workflow():
    res = client.post("/api/v1/workflows/wf-ghost/cancel")
    assert res.status_code == 404

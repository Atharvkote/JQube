import pytest
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

@pytest.fixture
def api_test_repo(tmp_path: Path):
    # Create simple repo
    (tmp_path / "pom.xml").write_text("""<project xmlns="http://maven.apache.org/POM/4.0.0">
        <modelVersion>4.0.0</modelVersion>
        <groupId>net.jqube</groupId>
        <artifactId>api-demo</artifactId>
        <version>1.0.0</version>
    </project>""", encoding="utf-8")

    src_dir = tmp_path / "src"
    src_dir.mkdir()
    (src_dir / "App.java").write_text("""package net.jqube;
public class App {
    public void start() {
        System.out.println("Started");
    }
}
""", encoding="utf-8")

    return tmp_path

def test_api_inspect_endpoint(api_test_repo: Path):
    res = client.post("/api/v1/context/inspect", json={"workspace_path": str(api_test_repo)})
    assert res.status_code == 200
    data = res.json()
    assert data["primary_language"] == "Java"
    assert data["total_files"] == 2

def test_api_index_endpoint(api_test_repo: Path):
    res = client.post("/api/v1/context/index", json={
        "workspace_path": str(api_test_repo),
        "force_reindex": True
    })
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "COMPLETED"
    assert data["total_files"] == 2
    assert data["symbols_count"] >= 1

def test_api_overview_endpoint(api_test_repo: Path):
    res = client.post("/api/v1/context/overview", json={"workspace_path": str(api_test_repo)})
    assert res.status_code == 200
    data = res.json()
    assert data["primary_language"] == "Java"

def test_api_file_context_endpoint(api_test_repo: Path):
    res = client.post("/api/v1/context/file", json={
        "workspace_path": str(api_test_repo),
        "file_path": "src/App.java"
    })
    assert res.status_code == 200
    data = res.json()
    assert data["file_path"] == "src/App.java"
    assert "public class App" in data["content"]
    assert len(data["symbols"]) >= 1

def test_api_symbols_search_endpoint(api_test_repo: Path):
    res = client.post("/api/v1/context/symbols", json={
        "workspace_path": str(api_test_repo),
        "symbol_name": "App"
    })
    assert res.status_code == 200
    data = res.json()
    assert data["matches_count"] >= 1
    assert data["symbols"][0]["name"] == "App"

def test_api_vulnerability_context_endpoint(api_test_repo: Path):
    res = client.post("/api/v1/context/vulnerability", json={
        "workspace_path": str(api_test_repo),
        "finding": {
            "finding_id": "find-1",
            "rule_id": "java.lang.App",
            "title": "Vulnerability in start method",
            "file_path": "src/App.java",
            "line_number": 3
        },
        "budget": {
            "max_tokens": 4000,
            "max_files": 5
        }
    })
    assert res.status_code == 200
    data = res.json()
    assert "findingContext" in data
    assert data["findingContext"]["affectedFile"] == "src/App.java"
    assert data["findingContext"]["containingSymbol"] == "start"
    assert len(data["retrievedItems"]) >= 1

def test_api_invalidate_endpoint(api_test_repo: Path):
    res = client.post("/api/v1/context/invalidate", json={"workspace_path": str(api_test_repo)})
    assert res.status_code == 200
    data = res.json()
    assert data["workspace_path"] == str(api_test_repo)

def test_api_security_error_handling(api_test_repo: Path):
    # Traversal in file_path
    res = client.post("/api/v1/context/file", json={
        "workspace_path": str(api_test_repo),
        "file_path": "../outside.txt"
    })
    assert res.status_code == 400
    assert "Path traversal" in res.json()["detail"]

    # Non-existent workspace
    res2 = client.post("/api/v1/context/inspect", json={
        "workspace_path": str(api_test_repo / "non_existent_folder")
    })
    assert res2.status_code == 404

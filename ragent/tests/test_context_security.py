import pytest
from pathlib import Path
from app.context.security import WorkspaceSecurity, SecurityError
from app.context.engine import RepositoryContextEngine

def test_secret_redaction_in_file_content(tmp_path: Path):
    src = tmp_path / "Config.java"
    src.write_text("""public class Config {
    private String awsKey = "AKIAIOSFODNN7EXAMPLE";
    private String ghToken = "ghp_123456789012345678901234567890123456";
    private String normalVar = "safe_identifier";
}
""", encoding="utf-8")

    content = WorkspaceSecurity.safe_read_text(src, redact_secrets=True)
    assert content is not None
    assert "AKIAIOSFODNN7EXAMPLE" not in content
    assert "ghp_123456789012345678901234567890123456" not in content
    assert "[REDACTED_SECRET]" in content
    assert "safe_identifier" in content

def test_secret_file_identification():
    assert WorkspaceSecurity.is_secret_file(".env") is True
    assert WorkspaceSecurity.is_secret_file(".env.production") is True
    assert WorkspaceSecurity.is_secret_file("id_rsa") is True
    assert WorkspaceSecurity.is_secret_file("server.key") is True
    assert WorkspaceSecurity.is_secret_file("cert.pem") is True
    assert WorkspaceSecurity.is_secret_file("service-account.json") is True

    # Safe files
    assert WorkspaceSecurity.is_secret_file("pom.xml") is False
    assert WorkspaceSecurity.is_secret_file("App.java") is False
    assert WorkspaceSecurity.is_secret_file(".env.example") is False

def test_workspace_path_validation(tmp_path: Path):
    # Valid existing dir
    ws = WorkspaceSecurity.validate_workspace_root(str(tmp_path))
    assert ws == tmp_path.resolve()

    # Non-existent dir
    with pytest.raises(FileNotFoundError):
        WorkspaceSecurity.validate_workspace_root(str(tmp_path / "non_existent"))

    # File instead of directory
    f = tmp_path / "file.txt"
    f.write_text("content", encoding="utf-8")
    with pytest.raises(NotADirectoryError):
        WorkspaceSecurity.validate_workspace_root(str(f))

    # Empty path
    with pytest.raises(SecurityError):
        WorkspaceSecurity.validate_workspace_root("")

def test_relative_path_traversal_prevention(tmp_path: Path):
    ws = tmp_path / "repo"
    ws.mkdir()
    (ws / "main.py").write_text("x=1", encoding="utf-8")

    with pytest.raises(SecurityError, match="Path traversal"):
        WorkspaceSecurity.validate_relative_path(ws, "../outside.txt")

    with pytest.raises(SecurityError, match="Path traversal"):
        WorkspaceSecurity.validate_relative_path(ws, "foo/../../bar.txt")

    # Safe nested path
    sub = ws / "sub"
    sub.mkdir()
    (sub / "child.py").write_text("y=2", encoding="utf-8")
    valid = WorkspaceSecurity.validate_relative_path(ws, "sub/child.py")
    assert valid == (sub / "child.py").resolve()

def test_engine_rejects_unauthorized_paths(tmp_path: Path):
    with pytest.raises(SecurityError):
        RepositoryContextEngine.get_file_context(
            workspace_path=str(tmp_path),
            file_path="../../etc/passwd"
        )

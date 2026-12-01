import os
import pytest
from pathlib import Path
from app.context.engine import RepositoryContextEngine
from app.context.tree_indexer import TreeIndexer
from app.context.security import WorkspaceSecurity, SecurityError

def test_gitignore_and_default_exclusions(tmp_path: Path):
    # Setup standard files and ignored files
    (tmp_path / "valid.py").write_text("print('ok')", encoding="utf-8")
    
    # Default ignored directory
    nm = tmp_path / "node_modules"
    nm.mkdir()
    (nm / "bad.js").write_text("console.log('bad')", encoding="utf-8")

    git_dir = tmp_path / ".git"
    git_dir.mkdir()
    (git_dir / "config").write_text("[core]", encoding="utf-8")

    # Custom .gitignore
    (tmp_path / ".gitignore").write_text("""
*.tmp
logs/*
!logs/important.log
""", encoding="utf-8")

    (tmp_path / "test.tmp").write_text("temporary", encoding="utf-8")
    
    logs_dir = tmp_path / "logs"
    logs_dir.mkdir()
    (logs_dir / "app.log").write_text("log data", encoding="utf-8")
    (logs_dir / "important.log").write_text("keep me", encoding="utf-8")

    indexer = TreeIndexer(tmp_path)
    nodes, stats = indexer.index()

    indexed_paths = {n.relative_path for n in nodes}
    assert "valid.py" in indexed_paths
    assert "node_modules/bad.js" not in indexed_paths
    assert ".git/config" not in indexed_paths
    assert "test.tmp" not in indexed_paths
    assert "logs/app.log" not in indexed_paths
    assert "logs/important.log" in indexed_paths

def test_binary_file_detection(tmp_path: Path):
    text_file = tmp_path / "source.py"
    text_file.write_text("x = 1", encoding="utf-8")

    binary_file = tmp_path / "data.bin"
    binary_file.write_bytes(b"\x00\x01\x02\x03\x04")

    img_file = tmp_path / "logo.png"
    img_file.write_bytes(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")

    indexer = TreeIndexer(tmp_path)
    nodes, _ = indexer.index()

    node_map = {n.file_name: n for n in nodes}
    assert node_map["source.py"].is_binary is False
    assert node_map["data.bin"].is_binary is True
    assert node_map["logo.png"].is_binary is True

def test_secret_file_exclusion(tmp_path: Path):
    env_file = tmp_path / ".env"
    env_file.write_text("SUPER_SECRET_KEY=12345678", encoding="utf-8")

    rsa_file = tmp_path / "id_rsa"
    rsa_file.write_text("-----BEGIN RSA PRIVATE KEY-----", encoding="utf-8")

    cert_key = tmp_path / "server.key"
    cert_key.write_text("private key content", encoding="utf-8")

    src = tmp_path / "app.py"
    src.write_text("print(1)", encoding="utf-8")

    indexer = TreeIndexer(tmp_path)
    nodes, _ = indexer.index()

    secret_nodes = [n for n in nodes if n.is_secret]
    assert len(secret_nodes) == 3
    for sn in secret_nodes:
        assert sn.category.value == "secret"
        assert sn.size_bytes == 0  # Content size stripped

def test_max_file_count_limit(tmp_path: Path):
    for i in range(25):
        (tmp_path / f"file_{i}.py").write_text(f"# file {i}", encoding="utf-8")

    indexer = TreeIndexer(tmp_path, max_files=10)
    nodes, stats = indexer.index()

    assert len(nodes) == 10
    assert stats["limit_reached"] is True

def test_max_directory_depth_limit(tmp_path: Path):
    curr = tmp_path
    for d in range(6):
        curr = curr / f"level_{d}"
        curr.mkdir()
        (curr / "test.py").write_text("x = 1", encoding="utf-8")

    indexer = TreeIndexer(tmp_path, max_depth=3)
    nodes, stats = indexer.index()

    max_indexed_depth = max(len(n.relative_path.split("/")) - 1 for n in nodes)
    assert max_indexed_depth <= 3

def test_path_traversal_prevention(tmp_path: Path):
    workspace = tmp_path / "workspace"
    workspace.mkdir()
    (workspace / "main.py").write_text("print('in workspace')", encoding="utf-8")

    outside = tmp_path / "outside.txt"
    outside.write_text("secret outside", encoding="utf-8")

    # Path traversal relative path should raise SecurityError
    with pytest.raises(SecurityError, match="Path traversal"):
        WorkspaceSecurity.validate_relative_path(workspace, "../outside.txt")

    with pytest.raises(SecurityError):
        WorkspaceSecurity.validate_relative_path(workspace, "..\\outside.txt")

def test_symlink_boundary_enforcement(tmp_path: Path):
    workspace = tmp_path / "ws"
    workspace.mkdir()
    (workspace / "internal.py").write_text("internal", encoding="utf-8")

    outside_dir = tmp_path / "outside"
    outside_dir.mkdir()
    outside_file = outside_dir / "escaped.txt"
    outside_file.write_text("escaped", encoding="utf-8")

    # Create safe symlink (points inside ws)
    safe_link = workspace / "link_internal.py"
    # Create unsafe symlink (points outside ws)
    unsafe_link = workspace / "link_outside.txt"

    try:
        safe_link.symlink_to(workspace / "internal.py")
        unsafe_link.symlink_to(outside_file)
    except OSError:
        pytest.skip("Symlink creation requires elevation on this Windows environment")

    # Safe link check
    assert WorkspaceSecurity.is_symlink_safe(workspace, safe_link) is True
    # Unsafe link check
    assert WorkspaceSecurity.is_symlink_safe(workspace, unsafe_link) is False

    with pytest.raises(SecurityError, match="Symlink.*resolves outside"):
        WorkspaceSecurity.validate_relative_path(workspace, "link_outside.txt")

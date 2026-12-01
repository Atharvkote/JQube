import hashlib
import pytest
from pathlib import Path
from app.context.engine import RepositoryContextEngine
from app.context.budget import ContextBudgetManager
from app.context.models import RetrievedContextItem, ContextItemRelevance

def test_file_content_hashing(tmp_path: Path):
    f1 = tmp_path / "hello.py"
    raw_content = b"print('hello world')\n"
    f1.write_bytes(raw_content)
    expected_hash = hashlib.sha256(raw_content).hexdigest()

    snapshot = RepositoryContextEngine.index_repository(str(tmp_path), force_reindex=True)
    node = next(n for n in snapshot.nodes if n.file_name == "hello.py")

    assert node.content_hash == expected_hash

def test_git_commit_sha_binding(tmp_path: Path):
    git_dir = tmp_path / ".git"
    git_dir.mkdir()
    fake_sha = "a1b2c3d4e5f6789012345678901234567890abcd"
    (git_dir / "HEAD").write_text("ref: refs/heads/main\n", encoding="utf-8")
    refs_heads = git_dir / "refs" / "heads"
    refs_heads.mkdir(parents=True)
    (refs_heads / "main").write_text(f"{fake_sha}\n", encoding="utf-8")

    (tmp_path / "app.py").write_text("x = 1", encoding="utf-8")

    snapshot = RepositoryContextEngine.index_repository(str(tmp_path), force_reindex=True)
    assert snapshot.commit_sha == fake_sha

def test_stale_index_invalidation_on_commit_change(tmp_path: Path):
    git_dir = tmp_path / ".git"
    git_dir.mkdir()
    sha_1 = "1111111111111111111111111111111111111111"
    (git_dir / "HEAD").write_text(f"{sha_1}\n", encoding="utf-8")

    (tmp_path / "main.py").write_text("v = 1", encoding="utf-8")

    snap1 = RepositoryContextEngine.index_repository(str(tmp_path), force_reindex=True)
    assert snap1.commit_sha == sha_1

    # Invalidate cache manually
    assert RepositoryContextEngine.invalidate_cache(str(tmp_path)) is True

    # Update commit SHA in .git/HEAD
    sha_2 = "2222222222222222222222222222222222222222"
    (git_dir / "HEAD").write_text(f"{sha_2}\n", encoding="utf-8")

    snap2 = RepositoryContextEngine.index_repository(str(tmp_path))
    assert snap2.commit_sha == sha_2

def test_token_budget_enforcement_and_boundary_truncation():
    mgr = ContextBudgetManager(max_tokens=100, max_files=3, max_lines_per_file=10)

    # 1. High priority item (small)
    item1 = RetrievedContextItem(
        file_path="src/Vulnerable.java",
        relevance=ContextItemRelevance.DIRECT_VULNERABILITY,
        score=1.0,
        reason="Vulnerability file",
        excerpt_type="COMPLETE_SOURCE",
        content="public class Vulnerable {\n    int x = 1;\n}"
    )

    # 2. Large item exceeding lines per file
    long_code = "\n".join([f"    int line_{i} = {i};" for i in range(50)])
    item2 = RetrievedContextItem(
        file_path="src/BigService.java",
        relevance=ContextItemRelevance.CROSS_FILE_REFERENCE,
        score=0.8,
        reason="Big service",
        excerpt_type="COMPLETE_SOURCE",
        content=long_code,
        start_line=20,
        end_line=30
    )

    # 3. Third item exceeding token budget
    item3 = RetrievedContextItem(
        file_path="src/Extra.java",
        relevance=ContextItemRelevance.RELATED_TEST,
        score=0.6,
        reason="Test file",
        excerpt_type="COMPLETE_SOURCE",
        content="public class Extra {}"
    )

    final_items, report = mgr.assemble_context([item1, item2, item3])

    assert len(final_items) >= 1
    assert report.total_estimated_tokens <= mgr.max_tokens or report.truncated is True
    assert report.token_estimation_method == "heuristic_4_chars_per_token"

    # item1 should be COMPLETE_SOURCE
    i1 = next(i for i in final_items if i.file_path == "src/Vulnerable.java")
    assert i1.excerpt_type == "COMPLETE_SOURCE"

    # item2 should be trimmed or downgraded
    i2 = next((i for i in final_items if i.file_path == "src/BigService.java"), None)
    if i2:
        assert i2.excerpt_type in {"PARTIAL_SOURCE", "METADATA_ONLY"}

def test_duplicate_snippet_removal():
    mgr = ContextBudgetManager(max_tokens=5000, max_files=10)

    item_a = RetrievedContextItem(
        file_path="src/App.java",
        relevance=ContextItemRelevance.DIRECT_VULNERABILITY,
        score=1.0,
        reason="Direct",
        excerpt_type="COMPLETE_SOURCE",
        content="class App {}"
    )
    # Duplicate with same file path
    item_dup = RetrievedContextItem(
        file_path="src/App.java",
        relevance=ContextItemRelevance.CROSS_FILE_REFERENCE,
        score=0.8,
        reason="Duplicate reference",
        excerpt_type="COMPLETE_SOURCE",
        content="class App {}"
    )

    final_items, report = mgr.assemble_context([item_a, item_dup])
    assert len(final_items) == 1
    assert final_items[0].relevance == ContextItemRelevance.DIRECT_VULNERABILITY

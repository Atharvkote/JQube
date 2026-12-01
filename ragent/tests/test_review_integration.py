import hashlib
import pytest
from pathlib import Path
from app.workflow.orchestrator import AgentWorkflowOrchestrator
from app.generation.engine import PatchGenerationEngine
from app.review.review_engine import PatchReviewEngine
from app.schemas.workflow import WorkflowRequest, WorkflowStatus
from app.schemas.analysis import FindingContext
from app.schemas.review import PatchReviewStatus

@pytest.fixture
def spring_boot_review_repo(tmp_path: Path):
    # 1. pom.xml
    (tmp_path / "pom.xml").write_text("""<project xmlns="http://maven.apache.org/POM/4.0.0">
    <modelVersion>4.0.0</modelVersion>
    <groupId>net.jqube</groupId>
    <artifactId>demo-app</artifactId>
    <version>1.0.0</version>
</project>""", encoding="utf-8")

    # 2. UserRepository.java
    src_dir = tmp_path / "src" / "main" / "java" / "net" / "jqube"
    src_dir.mkdir(parents=True)
    repo_file = src_dir / "UserRepository.java"
    repo_file.write_text("""package net.jqube;

import java.sql.Connection;
import java.sql.Statement;

public class UserRepository {
    private Connection connection;

    public UserRepository(Connection connection) {
        this.connection = connection;
    }

    public void findUser(String name) throws Exception {
        String sql = "SELECT * FROM users WHERE name = '" + name + "'";
        Statement stmt = connection.createStatement();
        stmt.executeQuery(sql);
    }
}
""", encoding="utf-8")

    # 3. UserRepositoryTest.java
    test_dir = tmp_path / "src" / "test" / "java" / "net" / "jqube"
    test_dir.mkdir(parents=True)
    test_file = test_dir / "UserRepositoryTest.java"
    test_file.write_text("""package net.jqube;

import org.junit.jupiter.api.Test;

public class UserRepositoryTest {
    @Test
    public void testFindUser() {}
}
""", encoding="utf-8")

    return tmp_path

def hash_workspace(root: Path):
    hashes = {}
    for p in root.rglob("*"):
        if p.is_file():
            hashes[str(p.relative_to(root))] = hashlib.sha256(p.read_bytes()).hexdigest()
    return hashes

@pytest.mark.asyncio
async def test_end_to_end_spring_boot_sqli_review_pipeline(spring_boot_review_repo: Path):
    # Step 0: Record baseline hashes
    pre_hashes = hash_workspace(spring_boot_review_repo)

    # Step 1: Run Phase 2 workflow
    finding = FindingContext(
        finding_id="find-e2e-review",
        rule_id="java.sql.sqli",
        title="SQL Injection in findUser",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserRepository.java",
        line_number=14,
        cwe="CWE-89"
    )
    req = WorkflowRequest(
        workspace_path=str(spring_boot_review_repo),
        finding=finding,
        model_provider="heuristic"
    )

    wf_res = await AgentWorkflowOrchestrator.run_workflow(req)
    assert wf_res.final_status == WorkflowStatus.COMPLETED

    # Step 2: Trigger Phase 3 patch generation
    patch_res = await PatchGenerationEngine.generate_for_workflow(
        workflow_id=wf_res.workflow_id,
        model_provider="heuristic"
    )
    assert patch_res.generation_status.value == "COMPLETED"

    # Step 3: Trigger Phase 4 independent review engine
    review_res = await PatchReviewEngine.review_patch(
        workflow_id=wf_res.workflow_id,
        max_correction_rounds=2,
        model_provider="heuristic"
    )

    # Step 4: Validate review outcomes
    assert review_res.review_status == PatchReviewStatus.APPROVED_FOR_VERIFICATION
    assert len(review_res.reviewer_results) == 5  # All 5 mandatory reviewers executed
    reviewer_types = {r.reviewer_type.value for r in review_res.reviewer_results}
    assert reviewer_types == {"SECURITY", "FUNCTIONAL", "COMPATIBILITY", "CODE_QUALITY", "TEST_QUALITY"}

    for r in review_res.reviewer_results:
        assert r.status.value in ("PASSED", "PASSED_WITH_WARNINGS")

    # Step 5: Strict workspace immutability check
    post_hashes = hash_workspace(spring_boot_review_repo)
    assert pre_hashes == post_hashes, "Workspace was mutated during review pipeline! Strict immutability violated."

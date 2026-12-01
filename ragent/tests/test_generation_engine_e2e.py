import hashlib
import pytest
from pathlib import Path
from app.workflow.orchestrator import AgentWorkflowOrchestrator
from app.generation.engine import PatchGenerationEngine
from app.schemas.workflow import (
    WorkflowRequest, WorkflowStatus, OperationType, ImplementationStep,
    RemediationPlan, ExecutionRequest, ExecutionStatus
)
from app.schemas.analysis import FindingContext
from app.schemas.generation import GenerationStatus, ChangeStrategy

@pytest.fixture
def spring_boot_repo(tmp_path: Path):
    # 1. pom.xml
    pom = tmp_path / "pom.xml"
    pom.write_text("""<project xmlns="http://maven.apache.org/POM/4.0.0">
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

    public void findUser(String name) throws Exception {
        String sql = "SELECT * FROM users WHERE name = '" + name + "'";
        Statement stmt = connection.createStatement();
        stmt.executeQuery(sql);
    }

    public int getActiveUserCount() {
        return 42;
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

def hash_workspace_files(root: Path):
    hashes = {}
    for p in root.rglob("*"):
        if p.is_file():
            hashes[str(p.relative_to(root))] = hashlib.sha256(p.read_bytes()).hexdigest()
    return hashes

@pytest.mark.asyncio
async def test_end_to_end_sqli_multi_file_patch_generation(spring_boot_repo: Path):
    # Step 0: Record on-disk hashes before generation
    pre_hashes = hash_workspace_files(spring_boot_repo)

    # Step 1: Run Phase 2 workflow to get context and plan
    finding = FindingContext(
        finding_id="find-sqli-e2e",
        rule_id="java.sql.sqli",
        title="SQL Injection in UserRepository.findUser",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserRepository.java",
        line_number=10,
        cwe="CWE-89"
    )
    req = WorkflowRequest(
        workspace_path=str(spring_boot_repo),
        finding=finding,
        model_provider="heuristic"
    )

    wf_res = await AgentWorkflowOrchestrator.run_workflow(req)
    assert wf_res.final_status == WorkflowStatus.COMPLETED
    assert wf_res.execution_request is not None

    # Step 2: Trigger Phase 3 PatchGenerationEngine
    result = await PatchGenerationEngine.generate_for_workflow(
        workflow_id=wf_res.workflow_id,
        max_retries=2,
        model_provider="heuristic"
    )

    # Step 3: Validate PatchGenerationResult
    assert result.generation_status == GenerationStatus.COMPLETED
    assert result.workflow_id == wf_res.workflow_id
    assert result.execution_id == wf_res.execution_request.execution_id
    assert result.total_files_changed >= 2
    assert result.patch_hash != ""

    # Check changed files
    assert any("UserRepository.java" in f for f in result.changed_files)
    assert any("UserRepositoryTest.java" in f for f in result.changed_files)

    # Check generated changes
    user_repo_change = next(c for c in result.generated_file_changes if "UserRepository.java" in c.file_path)
    assert user_repo_change.generation_status == GenerationStatus.COMPLETED
    assert "package net.jqube;" in user_repo_change.generated_content
    assert "PreparedStatement" in user_repo_change.generated_content
    # Unrelated method preserved!
    assert "getActiveUserCount" in user_repo_change.generated_content
    assert "42" in user_repo_change.generated_content

    test_change = next(c for c in result.generated_file_changes if "UserRepositoryTest.java" in c.file_path)
    assert test_change.generation_status == GenerationStatus.COMPLETED
    assert "@Test" in test_change.generated_content
    assert "testFindUser" in test_change.generated_content # existing test preserved

    # Step 4: STRICT IMMUTABILITY CHECK
    # Verify that the on-disk repository was NOT modified during generation
    post_hashes = hash_workspace_files(spring_boot_repo)
    assert pre_hashes == post_hashes, "Repository on disk was mutated! PatchGenerationEngine must not mutate workspace."

@pytest.mark.asyncio
async def test_full_file_rewrite_scenario(spring_boot_repo: Path):
    pre_hashes = hash_workspace_files(spring_boot_repo)

    steps = [
        ImplementationStep(
            step_id="step-rewrite",
            description="Complete rewrite of UserRepository",
            target_file="src/main/java/net/jqube/UserRepository.java",
            operation_type=OperationType.REWRITE_FILE,
            rationale="Restructure class to use safe try-with-resources",
            expected_change="Full class rewrite"
        )
    ]
    plan = RemediationPlan(
        plan_id="plan-rw",
        workflow_id="wf-rw",
        finding_id="find-rw",
        objective="Full file rewrite",
        root_cause_summary="Poor structure",
        proposed_strategy="Clean rewrite",
        implementation_steps=steps,
        target_files=["src/main/java/net/jqube/UserRepository.java"],
        expected_behavior="Clean file"
    )
    exec_req = ExecutionRequest(
        execution_id="exec-rw",
        workflow_id="wf-rw",
        plan_id="plan-rw",
        repository_root=str(spring_boot_repo),
        target_files=["src/main/java/net/jqube/UserRepository.java"],
        implementation_steps=steps,
        execution_status=ExecutionStatus.READY,
        readiness_notes="Ready for rewrite"
    )

    result = await PatchGenerationEngine.generate_patch(
        request=exec_req,
        plan=plan,
        max_retries=2,
        model_provider="heuristic"
    )

    assert result.generation_status == GenerationStatus.COMPLETED
    assert len(result.rewritten_files) == 1
    assert "src/main/java/net/jqube/UserRepository.java" in result.rewritten_files

    change = result.generated_file_changes[0]
    assert change.change_strategy == ChangeStrategy.FULL_FILE_REWRITE
    assert "package net.jqube;" in change.generated_content
    assert "public class UserRepository" in change.generated_content
    assert change.rationale != ""

    # Immutability check
    post_hashes = hash_workspace_files(spring_boot_repo)
    assert pre_hashes == post_hashes, "Workspace was mutated during full file rewrite!"

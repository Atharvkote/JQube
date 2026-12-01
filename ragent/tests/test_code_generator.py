import pytest
from pathlib import Path
from app.generation.code_generator import RepositoryAwareCodeGenerator
from app.schemas.workflow import (
    RemediationPlan, ImplementationStep, OperationType
)
from app.schemas.analysis import FindingContext
from app.schemas.generation import (
    FileGenerationTask, ChangeStrategy, GenerationStatus
)

@pytest.fixture
def sample_java_code():
    return """package net.jqube.service;

import java.sql.Connection;
import java.sql.Statement;

public class UserService {
    private Connection conn;

    public void findUser(String name) throws Exception {
        String sql = "SELECT * FROM users WHERE name = '" + name + "'";
        Statement stmt = conn.createStatement();
        stmt.executeQuery(sql);
    }

    public void existingSafeMethod() {
        System.out.println("Keep this method untouched");
    }
}
"""

@pytest.mark.asyncio
async def test_java_sqli_method_modification(sample_java_code: str, tmp_path: Path):
    plan = RemediationPlan(
        plan_id="plan-1",
        workflow_id="wf-1",
        finding_id="find-1",
        objective="Remediate SQL injection in UserService",
        root_cause_summary="Direct SQL concatenation",
        proposed_strategy="Use PreparedStatement",
        implementation_steps=[],
        target_files=["src/main/java/net/jqube/service/UserService.java"],
        expected_behavior="Secure parameterized query"
    )
    finding = FindingContext(
        finding_id="find-1",
        rule_id="java.sql.sqli",
        title="SQL Injection in UserService",
        severity="HIGH",
        file_path="src/main/java/net/jqube/service/UserService.java"
    )
    task = FileGenerationTask(
        task_id="t-1",
        step_id="step-1",
        file_path="src/main/java/net/jqube/service/UserService.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        target_symbol="findUser",
        original_content=sample_java_code,
        original_content_hash="orig-hash-123",
        expected_outcome="Parameterized PreparedStatement",
        constraints=[]
    )

    change = await RepositoryAwareCodeGenerator.generate_file_change(
        task=task,
        plan=plan,
        finding=finding,
        workspace_root=tmp_path,
        model_provider="heuristic"
    )

    assert change.generation_status == GenerationStatus.COMPLETED
    assert "package net.jqube.service;" in change.generated_content
    assert "import java.sql.PreparedStatement;" in change.generated_content
    assert "PreparedStatement pstmt = connection.prepareStatement" in change.generated_content or "pstmt" in change.generated_content
    # Crucial: verify other methods and package are preserved!
    assert "existingSafeMethod" in change.generated_content
    assert "Keep this method untouched" in change.generated_content
    assert "--- a/" in change.unified_diff
    assert "+++ b/" in change.unified_diff
    assert len(change.imports_added) > 0

@pytest.mark.asyncio
async def test_java_sqli_full_file_rewrite(sample_java_code: str, tmp_path: Path):
    plan = RemediationPlan(
        plan_id="plan-2",
        workflow_id="wf-2",
        finding_id="find-2",
        objective="Complete architectural rewrite of UserService",
        root_cause_summary="Severe design issues and SQL injection",
        proposed_strategy="Rewrite with resource-safe try-with-resources",
        implementation_steps=[],
        target_files=["src/main/java/net/jqube/service/UserService.java"],
        expected_behavior="Fully restructured"
    )
    finding = FindingContext(
        finding_id="find-2",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/net/jqube/service/UserService.java"
    )
    task = FileGenerationTask(
        task_id="t-2",
        step_id="step-rewrite",
        file_path="src/main/java/net/jqube/service/UserService.java",
        operation_type=OperationType.REWRITE_FILE,
        change_strategy=ChangeStrategy.FULL_FILE_REWRITE,
        original_content=sample_java_code,
        original_content_hash="orig-hash-456",
        expected_outcome="Clean PreparedStatement rewrite",
        constraints=[]
    )

    change = await RepositoryAwareCodeGenerator.generate_file_change(
        task=task,
        plan=plan,
        finding=finding,
        workspace_root=tmp_path,
        model_provider="heuristic"
    )

    assert change.change_strategy == ChangeStrategy.FULL_FILE_REWRITE
    assert "package net.jqube.service;" in change.generated_content
    assert "public class UserService" in change.generated_content
    assert "PreparedStatement" in change.generated_content
    assert change.rationale != ""
    assert change.preserved_behavior != ""

@pytest.mark.asyncio
async def test_regression_test_generation_for_java(tmp_path: Path):
    plan = RemediationPlan(
        plan_id="plan-test",
        workflow_id="wf-test",
        finding_id="find-test",
        objective="Add test suite",
        root_cause_summary="Verify SQL injection",
        proposed_strategy="JUnit test",
        implementation_steps=[],
        target_files=["src/test/java/net/jqube/service/UserServiceTest.java"],
        expected_behavior="Test asserting neutralization"
    )
    finding = FindingContext(
        finding_id="find-test",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/net/jqube/service/UserService.java"
    )
    task = FileGenerationTask(
        task_id="t-test",
        step_id="step-test",
        file_path="src/test/java/net/jqube/service/UserServiceTest.java",
        operation_type=OperationType.ADD_REGRESSION_TEST,
        change_strategy=ChangeStrategy.TEST_CREATION,
        original_content=None,
        original_content_hash=None,
        expected_outcome="Automated JUnit test",
        constraints=[]
    )

    change = await RepositoryAwareCodeGenerator.generate_file_change(
        task=task,
        plan=plan,
        finding=finding,
        workspace_root=tmp_path,
        model_provider="heuristic"
    )

    assert change.change_strategy == ChangeStrategy.TEST_CREATION
    assert "package net.jqube" in change.generated_content
    assert "@Test" in change.generated_content
    assert "public class UserServiceTest" in change.generated_content
    assert "--- a/" in change.unified_diff
    assert "+++ b/" in change.unified_diff

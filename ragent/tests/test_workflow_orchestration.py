import pytest
from pathlib import Path
from app.workflow.orchestrator import AgentWorkflowOrchestrator
from app.schemas.workflow import (
    WorkflowRequest, WorkflowStatus, StageName,
    StageStatus, PlanValidationOutcome, ExecutionStatus
)
from app.schemas.analysis import FindingContext

@pytest.fixture
def spring_boot_fixture(tmp_path: Path):
    # 1. pom.xml
    (tmp_path / "pom.xml").write_text("""<project xmlns="http://maven.apache.org/POM/4.0.0">
        <modelVersion>4.0.0</modelVersion>
        <groupId>net.jqube</groupId>
        <artifactId>demo-app</artifactId>
        <version>1.0.0</version>
        <dependencies>
            <dependency>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-starter-web</artifactId>
                <version>3.2.0</version>
            </dependency>
        </dependencies>
    </project>""", encoding="utf-8")

    # 2. Source file with SQL injection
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
}
""", encoding="utf-8")

    # 3. Test file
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

@pytest.mark.asyncio
async def test_end_to_end_successful_remediation_workflow(spring_boot_fixture: Path):
    finding = FindingContext(
        finding_id="find-sqli-real",
        rule_id="java.sql.sqli",
        title="SQL Injection in UserRepository.findUser",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserRepository.java",
        line_number=10,
        cwe="CWE-89"
    )

    req = WorkflowRequest(
        workspace_path=str(spring_boot_fixture),
        finding=finding,
        model_provider="heuristic"
    )

    res = await AgentWorkflowOrchestrator.run_workflow(req)

    assert res.final_status == WorkflowStatus.COMPLETED
    assert res.finding_id == "find-sqli-real"
    assert res.total_duration_ms is not None and res.total_duration_ms > 0

    # Verify stage progression
    stage_names = [s.stage_name for s in res.stage_results]
    assert StageName.REQUEST_INTAKE in stage_names
    assert StageName.CONTEXT_ACQUISITION in stage_names
    assert StageName.VULNERABILITY_ANALYSIS in stage_names
    assert StageName.REMEDIATION_PLANNING in stage_names
    assert StageName.PLAN_VALIDATION in stage_names
    assert StageName.EXECUTION_COORDINATION in stage_names

    for stage in res.stage_results:
        assert stage.status == StageStatus.COMPLETED

    # Verify analysis
    assert res.vulnerability_analysis is not None
    assert "SQL" in res.vulnerability_analysis["root_cause"] or "injection" in res.vulnerability_analysis["root_cause"].lower()

    # Verify remediation plan
    assert res.remediation_plan is not None
    assert any("UserRepository.java" in tf for tf in res.remediation_plan.target_files)
    assert len(res.remediation_plan.implementation_steps) >= 1

    # Verify plan validation
    assert res.plan_validation is not None
    assert res.plan_validation.is_valid is True
    assert res.plan_validation.outcome in {PlanValidationOutcome.VALID, PlanValidationOutcome.VALID_WITH_WARNINGS}

    # Verify execution coordination request
    assert res.execution_request is not None
    assert res.execution_request.execution_status == ExecutionStatus.READY
    assert res.execution_request.deferred_to_phase == "Phase 3 (Patch Generation Engine)"

@pytest.mark.asyncio
async def test_workflow_fails_on_invalid_workspace(tmp_path: Path):
    req = WorkflowRequest(
        workspace_path=str(tmp_path / "non_existent_dir"),
        finding=FindingContext(finding_id="f-bad-ws", title="Finding", rule_id="rule-1")
    )

    res = await AgentWorkflowOrchestrator.run_workflow(req)

    assert res.final_status == WorkflowStatus.FAILED
    assert len(res.errors) >= 1
    assert any("Workspace validation failed" in e for e in res.errors)

@pytest.mark.asyncio
async def test_workflow_blocks_on_insufficient_context(tmp_path: Path):
    # Empty directory with no files
    req = WorkflowRequest(
        workspace_path=str(tmp_path),
        finding=FindingContext(
            finding_id="f-no-ctx",
            title="Finding in void",
            file_path="non/existent/File.java",
            rule_id="rule-1"
        ),
        model_provider="heuristic"
    )

    res = await AgentWorkflowOrchestrator.run_workflow(req)

    assert res.final_status == WorkflowStatus.BLOCKED
    assert res.plan_validation is not None
    assert res.plan_validation.outcome == PlanValidationOutcome.INSUFFICIENT_CONTEXT

import pytest
from pathlib import Path
from app.review.review_context import ReviewContext
from app.review.reviewers.security_reviewer import SecurityReviewer
from app.review.reviewers.functional_reviewer import FunctionalReviewer
from app.review.reviewers.compatibility_reviewer import CompatibilityReviewer
from app.review.reviewers.code_quality_reviewer import CodeQualityReviewer
from app.review.reviewers.test_quality_reviewer import TestQualityReviewer
from app.schemas.review import ReviewerStatus, ReviewSeverity
from app.schemas.generation import (
    PatchGenerationResult, GeneratedFileChange, GenerationStatus, ChangeStrategy
)
from app.schemas.analysis import FindingContext
from app.schemas.workflow import RemediationPlan, OperationType, ImplementationStep

@pytest.fixture
def base_context(tmp_path: Path):
    finding = FindingContext(
        finding_id="find-sec-test",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserRepository.java",
        cwe="CWE-89"
    )
    plan = RemediationPlan(
        plan_id="plan-sec-test",
        workflow_id="wf-sec-test",
        finding_id="find-sec-test",
        objective="Remediate SQL injection",
        root_cause_summary="SQL concatenation",
        proposed_strategy="PreparedStatement",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Fix query",
                target_file="src/main/java/net/jqube/UserRepository.java",
                target_symbol="findUser",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                rationale="Fix SQLi",
                expected_change="Parameterize"
            ),
            ImplementationStep(
                step_id="step-2",
                description="Add test",
                target_file="src/test/java/net/jqube/UserRepositoryTest.java",
                operation_type=OperationType.ADD_REGRESSION_TEST,
                rationale="Regression test",
                expected_change="Add test"
            )
        ],
        target_files=["src/main/java/net/jqube/UserRepository.java"],
        expected_behavior="Secure execution"
    )
    return finding, plan, tmp_path

# =========================================================================
# 1. Security Reviewer Tests
# =========================================================================

@pytest.mark.asyncio
async def test_security_reviewer_accepts_clean_parameterized_query(base_context):
    finding, plan, tmp_path = base_context
    clean_code = """package net.jqube;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;

public class UserRepository {
    private Connection connection;
    public void findUser(String name) throws Exception {
        String sql = "SELECT * FROM users WHERE name = ?";
        try (PreparedStatement pstmt = connection.prepareStatement(sql)) {
            pstmt.setString(1, name);
            try (ResultSet rs = pstmt.executeQuery()) {}
        }
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-clean",
        implementation_step_id="step-1",
        file_path="src/main/java/net/jqube/UserRepository.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        generated_content=clean_code,
        generated_content_hash="h1",
        unified_diff="--- a\n+++ b",
        target_symbol="findUser",
        rationale="Parameterized",
        preserved_behavior="API preserved",
        generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p1", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = SecurityReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.PASSED
    assert len(result.findings) == 0

@pytest.mark.asyncio
async def test_security_reviewer_rejects_missing_parameter_binding(base_context):
    finding, plan, tmp_path = base_context
    # Placeholder ? is present, but pstmt.setString is MISSING
    flawed_code = """package net.jqube;
import java.sql.Connection;
import java.sql.PreparedStatement;

public class UserRepository {
    private Connection connection;
    public void findUser(String name) throws Exception {
        String sql = "SELECT * FROM users WHERE name = ?";
        PreparedStatement pstmt = connection.prepareStatement(sql);
        pstmt.executeQuery(); // Missing parameter binding!
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-incomplete",
        implementation_step_id="step-1",
        file_path="src/main/java/net/jqube/UserRepository.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        generated_content=flawed_code,
        generated_content_hash="h-inc",
        unified_diff="--- a\n+++ b",
        target_symbol="findUser",
        rationale="Attempted fix",
        preserved_behavior="",
        generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p-inc", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = SecurityReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.REJECTED
    assert any(f.category == "INCOMPLETE_PARAMETER_BINDING" for f in result.findings)
    assert any(f.blocking for f in result.findings)

@pytest.mark.asyncio
async def test_security_reviewer_rejects_disabled_auth_and_secrets(base_context):
    finding, plan, tmp_path = base_context
    code_with_flaws = """package net.jqube;
public class SecurityConfig {
    private String apiKey = "AKIA1234567890EXAMPLEKEY";
    void configure() {
        http.authorizeHttpRequests().anyRequest().permitAll();
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-bad", implementation_step_id="step-1",
        file_path="src/main/java/net/jqube/SecurityConfig.java",
        operation_type=OperationType.ADD_FILE, change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        generated_content=code_with_flaws, generated_content_hash="h-bad",
        unified_diff="--- a\n+++ b", rationale="", preserved_behavior="",
        generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p-bad", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = SecurityReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.REJECTED
    categories = {f.category for f in result.findings}
    assert "HARDCODED_CREDENTIAL" in categories
    assert "DISABLED_AUTHORIZATION" in categories

# =========================================================================
# 2. Functional Reviewer Tests
# =========================================================================

@pytest.mark.asyncio
async def test_functional_reviewer_rejects_swallowed_exceptions_and_leaks(base_context):
    finding, plan, tmp_path = base_context
    leaky_code = """package net.jqube;
import java.sql.Connection;
import java.sql.PreparedStatement;

public class Service {
    void run(Connection conn) {
        try {
            PreparedStatement pstmt = conn.prepareStatement("SELECT 1");
            pstmt.execute(); // Unclosed resource!
        } catch (Exception e) {
            // Silently swallowed!
        }
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-leak", implementation_step_id="step-1",
        file_path="src/main/java/net/jqube/Service.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        generated_content=leaky_code, generated_content_hash="h-leak",
        unified_diff="--- a\n+++ b", target_symbol="run",
        rationale="", preserved_behavior="", generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p-leak", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = FunctionalReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.REJECTED
    categories = {f.category for f in result.findings}
    assert "SWALLOWED_EXCEPTION" in categories
    assert "RESOURCE_LEAK" in categories

# =========================================================================
# 3. Compatibility Reviewer Tests
# =========================================================================

@pytest.mark.asyncio
async def test_compatibility_reviewer_rejects_package_mismatch_and_missing_import(base_context):
    finding, plan, tmp_path = base_context
    # File is in net/jqube/service but package says com.other
    incompatible_code = """package com.other;

public class Repository {
    void run() {
        PreparedStatement stmt; // Missing import!
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-compat", implementation_step_id="step-1",
        file_path="src/main/java/net/jqube/service/Repository.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        generated_content=incompatible_code, generated_content_hash="h-compat",
        unified_diff="--- a\n+++ b", rationale="", preserved_behavior="",
        generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p-compat", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = CompatibilityReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.REJECTED
    categories = {f.category for f in result.findings}
    assert "PACKAGE_MISMATCH" in categories
    assert "MISSING_IMPORT" in categories

# =========================================================================
# 4. Code Quality Reviewer Tests
# =========================================================================

@pytest.mark.asyncio
async def test_code_quality_reviewer_rejects_todo_stubs(base_context):
    finding, plan, tmp_path = base_context
    code_with_todo = """package net.jqube;
public class Worker {
    void process() {
        // TODO: implement actual security checks later
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-todo", implementation_step_id="step-1",
        file_path="src/main/java/net/jqube/Worker.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        generated_content=code_with_todo, generated_content_hash="h-todo",
        unified_diff="--- a\n+++ b", rationale="", preserved_behavior="",
        generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p-todo", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = CodeQualityReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.REJECTED
    assert any(f.category == "INCOMPLETE_IMPLEMENTATION" for f in result.findings)

# =========================================================================
# 5. Regression Test Quality Reviewer Tests
# =========================================================================

@pytest.mark.asyncio
async def test_test_quality_reviewer_rejects_empty_assertion_lambda(base_context):
    finding, plan, tmp_path = base_context
    # Section 6.E / 16.A specific requirement: assertDoesNotThrow(() -> {}) must be rejected!
    empty_test_code = """package net.jqube;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Assertions;

public class UserRepositoryTest {
    @Test
    public void testSqlInjection() {
        Assertions.assertDoesNotThrow(() -> {
            // empty lambda!
        });
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-empty-test", implementation_step_id="step-2",
        file_path="src/test/java/net/jqube/UserRepositoryTest.java",
        operation_type=OperationType.ADD_REGRESSION_TEST,
        change_strategy=ChangeStrategy.TEST_CREATION,
        generated_content=empty_test_code, generated_content_hash="h-et",
        unified_diff="--- a\n+++ b", rationale="", preserved_behavior="",
        generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p-et", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = TestQualityReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.REJECTED
    assert any(f.category == "EMPTY_ASSERTION" for f in result.findings)
    assert any(f.blocking for f in result.findings)

@pytest.mark.asyncio
async def test_test_quality_reviewer_accepts_meaningful_test(base_context):
    finding, plan, tmp_path = base_context
    meaningful_test_code = """package net.jqube;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Assertions;

public class UserRepositoryTest {
    @Test
    public void testSqlInjection() {
        String payload = "' OR 1=1 --";
        Assertions.assertDoesNotThrow(() -> {
            UserRepository repo = new UserRepository(null);
            repo.findUser(payload);
        });
    }
}
"""
    change = GeneratedFileChange(
        change_id="c-good-test", implementation_step_id="step-2",
        file_path="src/test/java/net/jqube/UserRepositoryTest.java",
        operation_type=OperationType.ADD_REGRESSION_TEST,
        change_strategy=ChangeStrategy.TEST_CREATION,
        generated_content=meaningful_test_code, generated_content_hash="h-gt",
        unified_diff="--- a\n+++ b", rationale="", preserved_behavior="",
        generation_status=GenerationStatus.COMPLETED
    )
    patch_res = PatchGenerationResult(
        generation_id="g1", workflow_id="wf1", execution_id="e1", finding_id="f1",
        generation_status=GenerationStatus.COMPLETED, generated_file_changes=[change],
        patch_hash="p-gt", created_at="now"
    )
    ctx = ReviewContext("wf1", patch_res, finding, plan, tmp_path)

    reviewer = TestQualityReviewer()
    result = await reviewer.review(ctx)

    assert result.status == ReviewerStatus.PASSED
    assert len(result.findings) == 0

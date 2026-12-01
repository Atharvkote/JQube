import pytest
from unittest.mock import patch
from pathlib import Path
from app.review.review_engine import PatchReviewEngine
from app.schemas.review import PatchReviewStatus, ReviewerType, ReviewSeverity
from app.schemas.generation import (
    PatchGenerationResult, GeneratedFileChange, GenerationStatus, ChangeStrategy
)
from app.schemas.workflow import (
    WorkflowRequest, WorkflowStatus, ExecutionRequest, ExecutionStatus,
    ImplementationStep, OperationType, RemediationPlan
)
from app.schemas.analysis import FindingContext
from app.workflow.context import WorkflowStateManager, WorkflowContext
from app.generation.engine import PatchGenerationEngine

@pytest.fixture
def workflow_setup(tmp_path: Path):
    src = tmp_path / "src" / "main" / "java" / "net" / "jqube" / "UserRepository.java"
    src.parent.mkdir(parents=True)
    src.write_text("package net.jqube;\npublic class UserRepository { public void findUser(String name) {} }\n", encoding="utf-8")

    finding = FindingContext(
        finding_id="find-corr",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserRepository.java"
    )
    req = WorkflowRequest(workspace_path=str(tmp_path), finding=finding, model_provider="heuristic")
    ctx = WorkflowContext("wf-correction-test", req, tmp_path)

    steps = [
        ImplementationStep(
            step_id="step-1",
            description="Fix query in findUser",
            target_file="src/main/java/net/jqube/UserRepository.java",
            target_symbol="findUser",
            operation_type=OperationType.MODIFY_EXISTING_METHOD,
            rationale="Fix SQLi",
            expected_change="Parameterize query"
        ),
        ImplementationStep(
            step_id="step-2",
            description="Add regression test",
            target_file="src/test/java/net/jqube/UserRepositoryTest.java",
            operation_type=OperationType.ADD_REGRESSION_TEST,
            rationale="Test neutralization",
            expected_change="JUnit test"
        )
    ]
    ctx.remediation_plan = RemediationPlan(
        plan_id="plan-corr",
        workflow_id="wf-correction-test",
        finding_id="find-corr",
        objective="Fix SQLi",
        root_cause_summary="SQL concatenation",
        proposed_strategy="PreparedStatement",
        implementation_steps=steps,
        target_files=["src/main/java/net/jqube/UserRepository.java"],
        expected_behavior="Secure"
    )
    ctx.execution_request = ExecutionRequest(
        execution_id="exec-corr",
        workflow_id="wf-correction-test",
        plan_id="plan-corr",
        repository_root=str(tmp_path),
        target_files=["src/main/java/net/jqube/UserRepository.java"],
        implementation_steps=steps,
        execution_status=ExecutionStatus.READY,
        readiness_notes="Ready"
    )
    ctx.status = WorkflowStatus.READY_FOR_EXECUTION
    WorkflowStateManager.register(ctx)
    return ctx

@pytest.mark.asyncio
async def test_correction_loop_remedies_defect_and_approves(workflow_setup):
    ctx = workflow_setup
    round_count = 0

    # Initial candidate with a flaw (missing parameter binding in findUser)
    flawed_code = (
        "package net.jqube;\n"
        "import java.sql.Connection;\n"
        "import java.sql.PreparedStatement;\n"
        "public class UserRepository {\n"
        "    private Connection connection;\n"
        "    public void findUser(String name) throws Exception {\n"
        "        String sql = \"SELECT * FROM users WHERE name = ?\";\n"
        "        PreparedStatement pstmt = connection.prepareStatement(sql);\n"
        "        pstmt.executeQuery(); // Missing binding!\n"
        "    }\n"
        "}\n"
    )
    test_code = (
        "package net.jqube;\n"
        "import org.junit.jupiter.api.Test;\n"
        "import org.junit.jupiter.api.Assertions;\n"
        "public class UserRepositoryTest {\n"
        "    @Test\n"
        "    public void testSqli() {\n"
        "        String payload = \"' OR 1=1 --\";\n"
        "        Assertions.assertDoesNotThrow(() -> {\n"
        "            UserRepository repo = new UserRepository();\n"
        "            repo.findUser(payload);\n"
        "        });\n"
        "    }\n"
        "}\n"
    )

    clean_code = (
        "package net.jqube;\n"
        "import java.sql.Connection;\n"
        "import java.sql.PreparedStatement;\n"
        "import java.sql.ResultSet;\n"
        "public class UserRepository {\n"
        "    private Connection connection;\n"
        "    public void findUser(String name) throws Exception {\n"
        "        String sql = \"SELECT * FROM users WHERE name = ?\";\n"
        "        try (PreparedStatement pstmt = connection.prepareStatement(sql)) {\n"
        "            pstmt.setString(1, name);\n"
        "            try (ResultSet rs = pstmt.executeQuery()) {}\n"
        "        }\n"
        "    }\n"
        "}\n"
    )

    initial_patch = PatchGenerationResult(
        generation_id="gen-round-1",
        workflow_id=ctx.workflow_id,
        execution_id=ctx.execution_request.execution_id,
        finding_id="find-corr",
        generation_status=GenerationStatus.COMPLETED,
        generated_file_changes=[
            GeneratedFileChange(
                change_id="c1", implementation_step_id="step-1",
                file_path="src/main/java/net/jqube/UserRepository.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                change_strategy=ChangeStrategy.METHOD_MODIFICATION,
                generated_content=flawed_code, generated_content_hash="hash-flawed",
                unified_diff="--- a\n+++ b", target_symbol="findUser",
                rationale="Round 1 flawed", preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            ),
            GeneratedFileChange(
                change_id="c2", implementation_step_id="step-2",
                file_path="src/test/java/net/jqube/UserRepositoryTest.java",
                operation_type=OperationType.ADD_REGRESSION_TEST,
                change_strategy=ChangeStrategy.TEST_CREATION,
                generated_content=test_code, generated_content_hash="hash-test",
                unified_diff="--- a\n+++ b", target_symbol="testSqli",
                rationale="Test", preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            )
        ],
        patch_hash="patch-hash-round-1",
        created_at="now"
    )
    ctx.patch_generation_result = initial_patch

    # Corrected patch mock for round 2
    corrected_patch = PatchGenerationResult(
        generation_id="gen-round-2",
        workflow_id=ctx.workflow_id,
        execution_id=ctx.execution_request.execution_id,
        finding_id="find-corr",
        generation_status=GenerationStatus.COMPLETED,
        generated_file_changes=[
            GeneratedFileChange(
                change_id="c1-fixed", implementation_step_id="step-1",
                file_path="src/main/java/net/jqube/UserRepository.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                change_strategy=ChangeStrategy.METHOD_MODIFICATION,
                generated_content=clean_code, generated_content_hash="hash-clean",
                unified_diff="--- a\n+++ b", target_symbol="findUser",
                rationale="Round 2 clean", preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            ),
            GeneratedFileChange(
                change_id="c2", implementation_step_id="step-2",
                file_path="src/test/java/net/jqube/UserRepositoryTest.java",
                operation_type=OperationType.ADD_REGRESSION_TEST,
                change_strategy=ChangeStrategy.TEST_CREATION,
                generated_content=test_code, generated_content_hash="hash-test",
                unified_diff="--- a\n+++ b", target_symbol="testSqli",
                rationale="Test", preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            )
        ],
        patch_hash="patch-hash-round-2",
        created_at="now"
    )

    async def mock_generate_patch(*args, **kwargs):
        nonlocal round_count
        round_count += 1
        return corrected_patch

    with patch.object(PatchGenerationEngine, "generate_patch", side_effect=mock_generate_patch):
        final_review = await PatchReviewEngine.review_patch(
            workflow_id=ctx.workflow_id,
            max_correction_rounds=2
        )

    assert round_count == 1  # Exactly 1 correction round triggered
    assert final_review.review_status == PatchReviewStatus.APPROVED_FOR_VERIFICATION
    assert final_review.patch_hash == "patch-hash-round-2"
    assert final_review.review_round == 2

    # Verify review history was preserved
    assert len(ctx.review_history) == 2
    assert ctx.review_history[0].review_status == PatchReviewStatus.REQUIRES_CHANGES
    assert ctx.review_history[1].review_status == PatchReviewStatus.APPROVED_FOR_VERIFICATION

@pytest.mark.asyncio
async def test_correction_budget_exhaustion(workflow_setup):
    ctx = workflow_setup

    flawed_code = "package net.jqube;\npublic class UserRepository { void bad() {} }"
    flawed_patch = PatchGenerationResult(
        generation_id="gen-f", workflow_id=ctx.workflow_id,
        execution_id="exec-corr", finding_id="find-corr",
        generation_status=GenerationStatus.COMPLETED,
        generated_file_changes=[
            GeneratedFileChange(
                change_id="cf", implementation_step_id="step-1",
                file_path="src/main/java/net/jqube/UserRepository.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                change_strategy=ChangeStrategy.METHOD_MODIFICATION,
                generated_content=flawed_code, generated_content_hash="h1",
                unified_diff="--- a\n+++ b", rationale="", preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            )
        ],
        patch_hash="hash-attempt-1", created_at="now"
    )
    ctx.patch_generation_result = flawed_patch

    gen_call_count = 0
    async def mock_generate_always_flawed(*args, **kwargs):
        nonlocal gen_call_count
        gen_call_count += 1
        return PatchGenerationResult(
            generation_id=f"gen-attempt-{gen_call_count+1}",
            workflow_id=ctx.workflow_id, execution_id="exec-corr",
            finding_id="find-corr", generation_status=GenerationStatus.COMPLETED,
            generated_file_changes=[
                GeneratedFileChange(
                    change_id=f"cf-{gen_call_count}", implementation_step_id="step-1",
                    file_path="src/main/java/net/jqube/UserRepository.java",
                    operation_type=OperationType.MODIFY_EXISTING_METHOD,
                    change_strategy=ChangeStrategy.METHOD_MODIFICATION,
                    generated_content=flawed_code, generated_content_hash="h1",
                    unified_diff="--- a\n+++ b", rationale="", preserved_behavior="",
                    generation_status=GenerationStatus.COMPLETED
                )
            ],
            patch_hash=f"hash-attempt-{gen_call_count+1}", created_at="now"
        )

    with patch.object(PatchGenerationEngine, "generate_patch", side_effect=mock_generate_always_flawed):
        result = await PatchReviewEngine.review_patch(
            workflow_id=ctx.workflow_id,
            max_correction_rounds=2
        )

    # Budget exhausted -> status remains REQUIRES_CHANGES
    assert result.review_status == PatchReviewStatus.REQUIRES_CHANGES
    assert gen_call_count == 2
    assert len(ctx.review_history) == 3

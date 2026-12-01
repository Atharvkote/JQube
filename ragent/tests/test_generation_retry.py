import pytest
from unittest.mock import patch
from pathlib import Path
from app.generation.coordinator import FileGenerationCoordinator
from app.schemas.workflow import (
    RemediationPlan, ImplementationStep, OperationType
)
from app.schemas.analysis import FindingContext
from app.schemas.generation import (
    FileGenerationTask, ChangeStrategy, GeneratedFileChange, GenerationStatus
)
from app.generation.code_generator import RepositoryAwareCodeGenerator

@pytest.fixture
def test_setup(tmp_path: Path):
    plan = RemediationPlan(
        plan_id="plan-retry",
        workflow_id="wf-retry",
        finding_id="find-retry",
        objective="Retry test",
        root_cause_summary="Testing retry budget",
        proposed_strategy="Retry logic",
        implementation_steps=[],
        target_files=["src/RetryTarget.java"],
        expected_behavior="Valid code"
    )
    finding = FindingContext(
        finding_id="find-retry",
        rule_id="java.sql.sqli",
        title="SQLi",
        severity="HIGH",
        file_path="src/RetryTarget.java"
    )
    task = FileGenerationTask(
        task_id="t-retry",
        step_id="step-retry",
        file_path="src/RetryTarget.java",
        operation_type=OperationType.ADD_FILE,
        change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        expected_outcome="Valid Java class",
        constraints=[]
    )
    return plan, finding, task, tmp_path

@pytest.mark.asyncio
async def test_retry_succeeds_on_second_attempt(test_setup):
    plan, finding, task, workspace_root = test_setup

    attempt_counter = 0

    async def mock_generate_file_change(*args, **kwargs):
        nonlocal attempt_counter
        attempt_counter += 1
        if attempt_counter == 1:
            # First attempt: invalid Java syntax (unmatched brace)
            bad_code = "public class RetryTarget { void broken() { "
            return GeneratedFileChange(
                change_id="chg-bad",
                implementation_step_id="step-retry",
                file_path="src/RetryTarget.java",
                operation_type=OperationType.ADD_FILE,
                change_strategy=ChangeStrategy.NEW_FILE_CREATION,
                generated_content=bad_code,
                generated_content_hash="bad-hash",
                unified_diff="--- a/src/RetryTarget.java\n+++ b/src/RetryTarget.java\n@@ -0,0 +1 @@\n+" + bad_code,
                rationale="Bad attempt",
                preserved_behavior="",
                generation_status=GenerationStatus.COMPLETED
            )
        else:
            # Second attempt: valid Java code
            good_code = "public class RetryTarget {\n    public void fixed() {}\n}\n"
            return GeneratedFileChange(
                change_id="chg-good",
                implementation_step_id="step-retry",
                file_path="src/RetryTarget.java",
                operation_type=OperationType.ADD_FILE,
                change_strategy=ChangeStrategy.NEW_FILE_CREATION,
                generated_content=good_code,
                generated_content_hash="good-hash",
                unified_diff="--- a/src/RetryTarget.java\n+++ b/src/RetryTarget.java\n@@ -0,0 +1,3 @@\n+public class RetryTarget {\n+    public void fixed() {}\n+}\n",
                rationale="Corrected attempt",
                preserved_behavior="Clean class",
                generation_status=GenerationStatus.COMPLETED
            )

    with patch.object(RepositoryAwareCodeGenerator, "generate_file_change", side_effect=mock_generate_file_change):
        changes, warnings, errors = await FileGenerationCoordinator.coordinate_generation(
            tasks=[task],
            plan=plan,
            finding=finding,
            workspace_root=workspace_root,
            max_retries=2
        )

    assert len(changes) == 1
    assert changes[0].change_id == "chg-good"
    assert changes[0].generation_status == GenerationStatus.COMPLETED
    assert attempt_counter == 2
    assert len(errors) == 0

@pytest.mark.asyncio
async def test_retry_fails_when_budget_exhausted(test_setup):
    plan, finding, task, workspace_root = test_setup

    async def mock_always_bad(*args, **kwargs):
        bad_code = "public class Broken {" # Mismatched brace
        return GeneratedFileChange(
            change_id="chg-broken",
            implementation_step_id="step-retry",
            file_path="src/RetryTarget.java",
            operation_type=OperationType.ADD_FILE,
            change_strategy=ChangeStrategy.NEW_FILE_CREATION,
            generated_content=bad_code,
            generated_content_hash="broken-hash",
            unified_diff="--- a/src/RetryTarget.java\n+++ b/src/RetryTarget.java\n@@ -0,0 +1 @@\n+" + bad_code,
            rationale="Always broken",
            preserved_behavior="",
            generation_status=GenerationStatus.COMPLETED
        )

    with patch.object(RepositoryAwareCodeGenerator, "generate_file_change", side_effect=mock_always_bad):
        changes, warnings, errors = await FileGenerationCoordinator.coordinate_generation(
            tasks=[task],
            plan=plan,
            finding=finding,
            workspace_root=workspace_root,
            max_retries=2
        )

    assert len(changes) == 1
    assert changes[0].generation_status == GenerationStatus.FAILED
    assert len(errors) > 0
    assert any("after 3 attempts" in e for e in errors)

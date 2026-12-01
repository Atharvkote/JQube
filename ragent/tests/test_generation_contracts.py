import pytest
from app.schemas.generation import (
    GenerationStatus, ChangeStrategy, FileGenerationTask,
    GeneratedFileChange, PatchValidationReport, PatchGenerationResult
)
from app.schemas.workflow import OperationType

def test_generation_status_enums():
    assert GenerationStatus.PENDING == "PENDING"
    assert GenerationStatus.GENERATING == "GENERATING"
    assert GenerationStatus.COMPLETED == "COMPLETED"
    assert GenerationStatus.PARTIALLY_COMPLETED == "PARTIALLY_COMPLETED"
    assert GenerationStatus.FAILED == "FAILED"
    assert GenerationStatus.BLOCKED == "BLOCKED"

def test_change_strategy_enums():
    assert ChangeStrategy.METHOD_MODIFICATION == "METHOD_MODIFICATION"
    assert ChangeStrategy.CLASS_MODIFICATION == "CLASS_MODIFICATION"
    assert ChangeStrategy.FULL_FILE_REWRITE == "FULL_FILE_REWRITE"
    assert ChangeStrategy.NEW_FILE_CREATION == "NEW_FILE_CREATION"
    assert ChangeStrategy.CONFIG_UPDATE == "CONFIG_UPDATE"
    assert ChangeStrategy.TEST_CREATION == "TEST_CREATION"

def test_file_generation_task_contract():
    task = FileGenerationTask(
        task_id="task-01",
        step_id="step-1",
        file_path="src/main/java/Service.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        target_symbol="execute",
        original_content="public class Service { void execute() {} }",
        original_content_hash="abc123hash",
        dependencies=[],
        required_imports=["java.util.List"],
        context={"framework": "Spring"},
        expected_outcome="Remediate injection vulnerability",
        constraints=["Preserve public API"]
    )
    assert task.task_id == "task-01"
    assert task.operation_type == OperationType.MODIFY_EXISTING_METHOD
    assert task.change_strategy == ChangeStrategy.METHOD_MODIFICATION
    assert task.original_content_hash == "abc123hash"

def test_generated_file_change_contract():
    change = GeneratedFileChange(
        change_id="change-01",
        implementation_step_id="step-1",
        file_path="src/main/java/Service.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        original_content_hash="orig-hash",
        generated_content="public class Service { void execute() { /* fixed */ } }",
        generated_content_hash="gen-hash",
        unified_diff="--- a/src/main/java/Service.java\n+++ b/src/main/java/Service.java\n@@ -1 +1 @@\n-old\n+new",
        target_symbol="execute",
        rationale="SQL injection fix",
        dependencies=[],
        imports_added=["java.sql.PreparedStatement"],
        imports_removed=["java.sql.Statement"],
        preserved_behavior="Preserved existing callers",
        potential_side_effects=[],
        generation_status=GenerationStatus.COMPLETED
    )
    assert change.change_id == "change-01"
    assert change.generation_status == GenerationStatus.COMPLETED
    assert "public class Service" in change.generated_content

def test_patch_generation_result_contract():
    result = PatchGenerationResult(
        generation_id="gen-100",
        workflow_id="wf-100",
        execution_id="exec-100",
        finding_id="find-100",
        repository_id="repo-1",
        base_commit_sha="a1b2c3d4e5",
        generation_status=GenerationStatus.COMPLETED,
        generated_file_changes=[],
        changed_files=["src/main/java/Service.java"],
        created_files=[],
        rewritten_files=[],
        modified_files=["src/main/java/Service.java"],
        total_files_changed=1,
        patch_hash="patch-hash-12345",
        generation_warnings=[],
        generation_errors=[],
        created_at="2026-11-15T00:00:00Z",
        completed_at="2026-11-15T00:00:05Z"
    )
    assert result.total_files_changed == 1
    assert result.generation_status == GenerationStatus.COMPLETED
    assert result.patch_hash == "patch-hash-12345"

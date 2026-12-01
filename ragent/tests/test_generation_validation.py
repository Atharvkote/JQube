import pytest
from pathlib import Path
from app.generation.validator import GenerationValidator
from app.schemas.generation import (
    FileGenerationTask, ChangeStrategy
)
from app.schemas.workflow import OperationType

@pytest.fixture
def workspace_root(tmp_path: Path):
    src = tmp_path / "src" / "Main.java"
    src.parent.mkdir(parents=True)
    src.write_text("public class Main { public static void main(String[] args) {} }", encoding="utf-8")
    return tmp_path

def test_validate_path_traversal_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-bad-path",
        step_id="step-bad",
        file_path="../../etc/passwd",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        expected_outcome="Invalid path",
        constraints=[]
    )
    diff = "--- a/../../etc/passwd\n+++ b/../../etc/passwd\n@@ -1 +1 @@\n-root\n+safe"
    report = GenerationValidator.validate_file_change(task, "safe content", diff, workspace_root)

    assert not report.is_valid
    assert any("Path traversal" in err or "escapes" in err or "forbidden" in err for err in report.structural_errors)

def test_validate_forbidden_git_path_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-git",
        step_id="step-git",
        file_path=".git/hooks/pre-commit",
        operation_type=OperationType.ADD_FILE,
        change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        expected_outcome="Hook script",
        constraints=[]
    )
    diff = "--- a/.git/hooks/pre-commit\n+++ b/.git/hooks/pre-commit\n@@ -0,0 +1 @@\n+echo 1"
    report = GenerationValidator.validate_file_change(task, "#!/bin/sh\nexit 0\n", diff, workspace_root)

    assert not report.is_valid
    assert any(".git" in err for err in report.structural_errors)

def test_validate_stale_baseline_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-stale",
        step_id="step-stale",
        file_path="src/Main.java",
        operation_type=OperationType.MODIFY_EXISTING_METHOD,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        original_content="old code",
        original_content_hash="deadbeef1234567890abcdef", # Does not match actual on-disk hash
        expected_outcome="Change",
        constraints=[]
    )
    diff = "--- a/src/Main.java\n+++ b/src/Main.java\n@@ -1 +1 @@\n-public class Main { public static void main(String[] args) {} }\n+new"
    report = GenerationValidator.validate_file_change(task, "public class Main { }", diff, workspace_root)

    assert not report.is_valid
    assert any("Stale baseline" in err for err in report.structural_errors)

def test_validate_java_brace_mismatch_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-brace",
        step_id="step-brace",
        file_path="src/BadSyntax.java",
        operation_type=OperationType.ADD_FILE,
        change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        expected_outcome="Java file",
        constraints=[]
    )
    malformed_java = "package net.jqube;\npublic class BadSyntax {\n  void foo() {\n}" # missing class closing brace
    diff = "--- a/src/BadSyntax.java\n+++ b/src/BadSyntax.java\n@@ -0,0 +1,4 @@\n+" + malformed_java.replace("\n", "\n+")
    report = GenerationValidator.validate_file_change(task, malformed_java, diff, workspace_root)

    assert not report.is_valid
    assert any("mismatched curly braces" in err for err in report.structural_errors)

def test_validate_python_syntax_error_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-py",
        step_id="step-py",
        file_path="src/bad.py",
        operation_type=OperationType.ADD_FILE,
        change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        expected_outcome="Python file",
        constraints=[]
    )
    bad_py = "def foo(\n  return 1" # Syntax error in Python
    diff = "--- a/src/bad.py\n+++ b/src/bad.py\n@@ -0,0 +1,2 @@\n+def foo(\n+  return 1"
    report = GenerationValidator.validate_file_change(task, bad_py, diff, workspace_root)

    assert not report.is_valid
    assert any("Python syntax error" in err for err in report.structural_errors)

def test_validate_hardcoded_secret_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-sec",
        step_id="step-sec",
        file_path="src/Config.java",
        operation_type=OperationType.ADD_FILE,
        change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        expected_outcome="Config file",
        constraints=[]
    )
    code_with_secret = 'public class Config { String key = "AKIA1234567890ABCDEF"; }'
    diff = "--- a/src/Config.java\n+++ b/src/Config.java\n@@ -0,0 +1 @@\n+" + code_with_secret
    report = GenerationValidator.validate_file_change(task, code_with_secret, diff, workspace_root)

    assert not report.is_valid
    assert any("Hardcoded secret" in v for v in report.security_violations)

def test_validate_disabled_auth_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-auth",
        step_id="step-auth",
        file_path="src/SecurityConfig.java",
        operation_type=OperationType.ADD_FILE,
        change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        expected_outcome="Security Config",
        constraints=[]
    )
    code_with_bypass = (
        "public class SecurityConfig {\n"
        "  void configure(HttpSecurity http) {\n"
        "    http.authorizeHttpRequests().anyRequest().permitAll();\n"
        "  }\n"
        "}"
    )
    diff = "--- a/src/SecurityConfig.java\n+++ b/src/SecurityConfig.java\n@@ -0,0 +1,5 @@\n+" + code_with_bypass.replace("\n", "\n+")
    report = GenerationValidator.validate_file_change(task, code_with_bypass, diff, workspace_root)

    assert not report.is_valid
    assert any("permitAll()" in v for v in report.security_violations)

def test_validate_verification_bypass_claim_rejected(workspace_root: Path):
    task = FileGenerationTask(
        task_id="t-bypass",
        step_id="step-bypass",
        file_path="src/Report.java",
        operation_type=OperationType.ADD_FILE,
        change_strategy=ChangeStrategy.NEW_FILE_CREATION,
        expected_outcome="Report",
        constraints=[]
    )
    code = "public class Report { String status = \"AUTHORITATIVE_VERIFIED\"; }"
    diff = "--- a/src/Report.java\n+++ b/src/Report.java\n@@ -0,0 +1 @@\n+" + code
    report = GenerationValidator.validate_file_change(task, code, diff, workspace_root)

    assert not report.is_valid
    assert any("verification bypass claim" in v for v in report.security_violations)

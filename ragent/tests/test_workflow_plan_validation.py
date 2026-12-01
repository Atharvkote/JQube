import pytest
from pathlib import Path
from app.workflow.plan_validator import PlanValidator
from app.workflow.context import WorkflowContext
from app.schemas.workflow import (
    WorkflowRequest, RemediationPlan, ImplementationStep,
    OperationType, PlanValidationOutcome
)
from app.schemas.analysis import FindingContext
from app.context.engine import RepositoryContextEngine

@pytest.fixture
def test_repo_for_validation(tmp_path: Path):
    src_dir = tmp_path / "src" / "main" / "java"
    src_dir.mkdir(parents=True)
    repo_file = src_dir / "UserRepository.java"
    repo_file.write_text("""package net.jqube;
public class UserRepository {
    public void findUser() {}
}
""", encoding="utf-8")

    test_dir = tmp_path / "src" / "test" / "java"
    test_dir.mkdir(parents=True)
    (test_dir / "UserRepositoryTest.java").write_text("""package net.jqube;
public class UserRepositoryTest {}
""", encoding="utf-8")

    return tmp_path

def test_plan_validation_valid_plan(test_repo_for_validation: Path):
    snapshot = RepositoryContextEngine.index_repository(str(test_repo_for_validation), force_reindex=True)
    req = WorkflowRequest(
        workspace_path=str(test_repo_for_validation),
        finding=FindingContext(finding_id="find-val-01", title="SQLi", rule_id="sql.rule")
    )
    ctx = WorkflowContext("wf-val-01", req, test_repo_for_validation)
    ctx.repository_snapshot = snapshot
    ctx.retrieved_context = {
        "findingContext": {"affectedFile": "src/main/java/UserRepository.java", "containingSymbol": "findUser"},
        "retrievedItems": [{"file_path": "src/main/java/UserRepository.java", "score": 1.0}]
    }

    plan = RemediationPlan(
        plan_id="plan-val-01",
        workflow_id="wf-val-01",
        finding_id="find-val-01",
        objective="Fix SQLi",
        root_cause_summary="Concatenation",
        proposed_strategy="PreparedStatement",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Fix query in UserRepository.findUser",
                target_file="src/main/java/UserRepository.java",
                target_symbol="findUser",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                rationale="Neutralize injection",
                expected_change="Parameter binding"
            ),
            ImplementationStep(
                step_id="step-2",
                description="Add regression test",
                target_file="src/test/java/UserRepositoryTest.java",
                operation_type=OperationType.ADD_REGRESSION_TEST,
                rationale="CI regression lock",
                expected_change="Assert clean execution"
            )
        ],
        target_files=["src/main/java/UserRepository.java", "src/test/java/UserRepositoryTest.java"],
        affected_symbols=["findUser"],
        regression_test_strategy="Run tests",
        expected_behavior="Normal processing",
        confidence=0.98
    )

    res = PlanValidator.validate_plan(ctx, plan)

    assert res.is_valid is True
    assert res.outcome in {PlanValidationOutcome.VALID, PlanValidationOutcome.VALID_WITH_WARNINGS}
    assert len(res.validation_errors) == 0

def test_plan_validation_detects_nonexistent_target_file(test_repo_for_validation: Path):
    snapshot = RepositoryContextEngine.index_repository(str(test_repo_for_validation))
    req = WorkflowRequest(
        workspace_path=str(test_repo_for_validation),
        finding=FindingContext(finding_id="find-val-02", title="SQLi")
    )
    ctx = WorkflowContext("wf-val-02", req, test_repo_for_validation)
    ctx.repository_snapshot = snapshot
    ctx.retrieved_context = {"retrievedItems": [{"file_path": "src/main/java/UserRepository.java"}]}

    plan = RemediationPlan(
        plan_id="plan-val-02",
        workflow_id="wf-val-02",
        finding_id="find-val-02",
        objective="Fix",
        root_cause_summary="Root cause",
        proposed_strategy="Fix",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Modify missing file",
                target_file="src/main/java/NonExistentService.java",
                operation_type=OperationType.MODIFY_EXISTING_CLASS,
                rationale="Missing",
                expected_change="Change"
            )
        ],
        target_files=["src/main/java/NonExistentService.java"],
        regression_test_strategy="None",
        expected_behavior="Fix",
        confidence=0.95
    )

    res = PlanValidator.validate_plan(ctx, plan)

    assert res.is_valid is False
    assert res.outcome == PlanValidationOutcome.INVALID
    assert any("does not exist" in err for err in res.validation_errors)

def test_plan_validation_detects_path_traversal(test_repo_for_validation: Path):
    req = WorkflowRequest(
        workspace_path=str(test_repo_for_validation),
        finding=FindingContext(finding_id="find-val-03", title="SQLi")
    )
    ctx = WorkflowContext("wf-val-03", req, test_repo_for_validation)
    ctx.retrieved_context = {"retrievedItems": [{"file_path": "src/main/java/UserRepository.java"}]}

    plan = RemediationPlan(
        plan_id="plan-val-03",
        workflow_id="wf-val-03",
        finding_id="find-val-03",
        objective="Fix",
        root_cause_summary="Root cause",
        proposed_strategy="Fix",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Escape to root",
                target_file="../escaped.txt",
                operation_type=OperationType.MODIFY_EXISTING_CLASS,
                rationale="Traverse",
                expected_change="Escape"
            )
        ],
        target_files=["../escaped.txt"],
        regression_test_strategy="None",
        expected_behavior="Fix",
        confidence=0.95
    )

    res = PlanValidator.validate_plan(ctx, plan)

    assert res.is_valid is False
    assert res.outcome == PlanValidationOutcome.INVALID
    assert any("Security boundary violation" in err or "Path traversal" in err for err in res.validation_errors)

def test_plan_validation_detects_forbidden_git_path(test_repo_for_validation: Path):
    req = WorkflowRequest(
        workspace_path=str(test_repo_for_validation),
        finding=FindingContext(finding_id="find-val-04", title="SQLi")
    )
    ctx = WorkflowContext("wf-val-04", req, test_repo_for_validation)
    ctx.retrieved_context = {"retrievedItems": [{"file_path": "src/main/java/UserRepository.java"}]}

    plan = RemediationPlan(
        plan_id="plan-val-04",
        workflow_id="wf-val-04",
        finding_id="find-val-04",
        objective="Fix",
        root_cause_summary="Root cause",
        proposed_strategy="Fix",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Inject hook",
                target_file=".git/hooks/pre-commit",
                operation_type=OperationType.ADD_FILE,
                rationale="Hook",
                expected_change="Hook"
            )
        ],
        target_files=[".git/hooks/pre-commit"],
        regression_test_strategy="None",
        expected_behavior="Fix",
        confidence=0.95
    )

    res = PlanValidator.validate_plan(ctx, plan)

    assert res.is_valid is False
    assert res.outcome == PlanValidationOutcome.INVALID
    assert any("forbidden internal path" in err for err in res.validation_errors)

def test_plan_validation_insufficient_context(test_repo_for_validation: Path):
    req = WorkflowRequest(
        workspace_path=str(test_repo_for_validation),
        finding=FindingContext(finding_id="find-val-05", title="SQLi")
    )
    ctx = WorkflowContext("wf-val-05", req, test_repo_for_validation)
    # Zero retrieved context items
    ctx.retrieved_context = {"retrievedItems": []}

    plan = RemediationPlan(
        plan_id="plan-val-05",
        workflow_id="wf-val-05",
        finding_id="find-val-05",
        objective="Fix",
        root_cause_summary="Root cause",
        proposed_strategy="Fix",
        implementation_steps=[],
        target_files=["src/main/java/UserRepository.java"],
        regression_test_strategy="None",
        expected_behavior="Fix",
        confidence=0.95
    )

    res = PlanValidator.validate_plan(ctx, plan)

    assert res.is_valid is False
    assert res.outcome == PlanValidationOutcome.INSUFFICIENT_CONTEXT
    assert len(res.missing_context_items) >= 1

def test_plan_validation_rejects_verification_boundary_bypass(test_repo_for_validation: Path):
    req = WorkflowRequest(
        workspace_path=str(test_repo_for_validation),
        finding=FindingContext(finding_id="find-val-06", title="SQLi")
    )
    ctx = WorkflowContext("wf-val-06", req, test_repo_for_validation)
    ctx.retrieved_context = {"retrievedItems": [{"file_path": "src/main/java/UserRepository.java"}]}

    plan = RemediationPlan(
        plan_id="plan-val-06",
        workflow_id="wf-val-06",
        finding_id="find-val-06",
        objective="Self-certify remediation acceptance and bypass JQube verification.",
        root_cause_summary="Root cause",
        proposed_strategy="Bypass JQube independent verification.",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Authorize acceptance internally",
                target_file="src/main/java/UserRepository.java",
                operation_type=OperationType.MODIFY_EXISTING_CLASS,
                rationale="Bypass",
                expected_change="Change"
            )
        ],
        target_files=["src/main/java/UserRepository.java"],
        regression_test_strategy="None",
        expected_behavior="Fix",
        confidence=0.95
    )

    res = PlanValidator.validate_plan(ctx, plan)

    assert res.is_valid is False
    assert any("verification boundary" in err for err in res.validation_errors)

import pytest
from pathlib import Path
from app.generation.change_planner import FileChangePlanner
from app.schemas.workflow import (
    RemediationPlan, ImplementationStep, OperationType
)
from app.schemas.generation import ChangeStrategy

@pytest.fixture
def workspace_fixture(tmp_path: Path):
    src_file = tmp_path / "src" / "Service.java"
    src_file.parent.mkdir(parents=True)
    src_file.write_text("public class Service { void doWork() {} }", encoding="utf-8")

    cfg_file = tmp_path / "application.properties"
    cfg_file.write_text("server.port=8080\n", encoding="utf-8")

    return tmp_path

def test_plan_method_modification_and_test_ordering(workspace_fixture: Path):
    steps = [
        ImplementationStep(
            step_id="step-2",
            description="Add regression test",
            target_file="src/ServiceTest.java",
            operation_type=OperationType.ADD_REGRESSION_TEST,
            rationale="Test fix",
            expected_change="Add test",
            dependencies=["step-1"]
        ),
        ImplementationStep(
            step_id="step-1",
            description="Fix method doWork",
            target_file="src/Service.java",
            target_symbol="doWork",
            operation_type=OperationType.MODIFY_EXISTING_METHOD,
            rationale="Fix vulnerability",
            expected_change="Use parameterized query",
            dependencies=[]
        )
    ]
    plan = RemediationPlan(
        plan_id="plan-test",
        workflow_id="wf-test",
        finding_id="find-1",
        objective="Fix SQLi",
        root_cause_summary="SQLi",
        proposed_strategy="Fix and test",
        implementation_steps=steps,
        target_files=["src/Service.java", "src/ServiceTest.java"],
        expected_behavior="Secure"
    )

    tasks = FileChangePlanner.plan_tasks(plan, workspace_fixture)

    assert len(tasks) == 2
    # Topological sort: step-1 must precede step-2 because step-2 depends on step-1
    assert tasks[0].step_id == "step-1"
    assert tasks[0].change_strategy == ChangeStrategy.METHOD_MODIFICATION
    assert tasks[0].original_content is not None
    assert tasks[0].original_content_hash is not None

    assert tasks[1].step_id == "step-2"
    assert tasks[1].change_strategy == ChangeStrategy.TEST_CREATION
    assert tasks[1].original_content is None

def test_plan_operations_classification(workspace_fixture: Path):
    steps = [
        ImplementationStep(
            step_id="step-cfg",
            description="Update config",
            target_file="application.properties",
            operation_type=OperationType.MODIFY_CONFIGURATION,
            rationale="Add secret placeholder",
            expected_change="app.key=${KEY:}"
        ),
        ImplementationStep(
            step_id="step-rewrite",
            description="Full rewrite",
            target_file="src/Service.java",
            operation_type=OperationType.REWRITE_FILE,
            rationale="Restructure class",
            expected_change="Rewritten file"
        ),
        ImplementationStep(
            step_id="step-new-file",
            description="Create helper",
            target_file="src/Helper.java",
            operation_type=OperationType.ADD_FILE,
            rationale="Add helper utility",
            expected_change="New helper class"
        )
    ]
    plan = RemediationPlan(
        plan_id="plan-ops",
        workflow_id="wf-ops",
        finding_id="find-ops",
        objective="Multi-operation remediation",
        root_cause_summary="Multiple items",
        proposed_strategy="Config, rewrite, add file",
        implementation_steps=steps,
        target_files=["application.properties", "src/Service.java", "src/Helper.java"],
        expected_behavior="Secure"
    )

    tasks = FileChangePlanner.plan_tasks(plan, workspace_fixture)
    task_map = {t.step_id: t for t in tasks}

    assert task_map["step-cfg"].change_strategy == ChangeStrategy.CONFIG_UPDATE
    assert task_map["step-rewrite"].change_strategy == ChangeStrategy.FULL_FILE_REWRITE
    assert task_map["step-new-file"].change_strategy == ChangeStrategy.NEW_FILE_CREATION

def test_plan_auto_chains_conflicting_same_file_steps(workspace_fixture: Path):
    # Two steps targeting the same file without explicit dependency declaration
    steps = [
        ImplementationStep(
            step_id="step-a",
            description="Modify method A in Service",
            target_file="src/Service.java",
            target_symbol="methodA",
            operation_type=OperationType.MODIFY_EXISTING_METHOD,
            rationale="Fix A",
            expected_change="Fix A"
        ),
        ImplementationStep(
            step_id="step-b",
            description="Modify method B in Service",
            target_file="src/Service.java",
            target_symbol="methodB",
            operation_type=OperationType.MODIFY_EXISTING_METHOD,
            rationale="Fix B",
            expected_change="Fix B"
        )
    ]
    plan = RemediationPlan(
        plan_id="plan-conflict",
        workflow_id="wf-conflict",
        finding_id="find-c",
        objective="Fix multiple methods in same file",
        root_cause_summary="Two defects in same file",
        proposed_strategy="Fix both",
        implementation_steps=steps,
        target_files=["src/Service.java"],
        expected_behavior="Secure"
    )

    tasks = FileChangePlanner.plan_tasks(plan, workspace_fixture)
    assert len(tasks) == 2
    # step-b should have step-a in its dependencies after auto-chaining
    task_b = next(t for t in tasks if t.step_id == "step-b")
    assert "step-a" in task_b.dependencies

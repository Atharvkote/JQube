import pytest
from pathlib import Path
from app.workflow.planner import RemediationPlanner
from app.workflow.context import WorkflowContext
from app.schemas.workflow import WorkflowRequest, OperationType
from app.schemas.analysis import FindingContext, AnalysisResponse

@pytest.fixture
def plan_fixture_context():
    finding = FindingContext(
        finding_id="find-sqli-99",
        rule_id="java.sql.sqli",
        title="SQL Injection in UserRepository",
        severity="HIGH",
        file_path="src/main/java/UserRepository.java",
        code_snippet="String q = 'SELECT * FROM users WHERE name = ' + name;"
    )
    req = WorkflowRequest(
        workspace_path="C:/Project",
        finding=finding
    )
    ctx = WorkflowContext("wf-plan-01", req, Path("C:/Project"))
    ctx.retrieved_context = {
        "findingContext": {
            "affectedFile": "src/main/java/UserRepository.java",
            "containingSymbol": "findUser"
        },
        "retrievedItems": [
            {
                "file_path": "src/main/java/UserRepository.java",
                "relevance": "DIRECT_VULNERABILITY",
                "score": 1.0
            },
            {
                "file_path": "src/test/java/UserRepositoryTest.java",
                "relevance": "RELATED_TEST",
                "score": 0.8
            }
        ],
        "dependencies": [{"name": "org.postgresql:postgresql"}]
    }
    return ctx

def test_planner_creates_multi_step_plan(plan_fixture_context):
    analysis = AnalysisResponse(
        finding_id="find-sqli-99",
        root_cause="Direct SQL concatenation allows statement injection.",
        vulnerability_explanation="User input breaks query syntax.",
        attack_scenario="Attacker sends ' OR 1=1 --",
        technical_impact="Database confidentiality breach",
        business_impact="Compliance violation",
        confidence_score=0.96,
        confidence_assessment="HIGH",
        recommended_fix="Use PreparedStatement parameter placeholders.",
        alternative_fixes=["Use Spring Data JPA queries"],
        affected_files=["src/main/java/UserRepository.java"],
        proposed_changes_summary="Replace statement concatenation with PreparedStatement query.",
        regression_risks=["Ensure parameter mapping matches query"],
        verification_plan=["Execute injection payload test", "Run unit test suite"],
        references=["https://cwe.mitre.org/data/definitions/89.html"],
        analysis_timestamp="2026-11-15T00:00:00Z"
    )

    plan = RemediationPlanner.create_remediation_plan(plan_fixture_context, analysis)

    assert plan.plan_id.startswith("plan-")
    assert plan.workflow_id == "wf-plan-01"
    assert plan.finding_id == "find-sqli-99"
    assert any("UserRepository.java" in tf for tf in plan.target_files)
    assert any("UserRepositoryTest.java" in tf for tf in plan.target_files)

    # Step 1: Code remediation
    step1 = plan.implementation_steps[0]
    assert step1.target_file == "src/main/java/UserRepository.java"
    assert step1.target_symbol == "findUser"
    assert step1.operation_type == OperationType.MODIFY_EXISTING_METHOD

    # Step 2: Regression test
    step2 = plan.implementation_steps[1]
    assert step2.target_file == "src/test/java/UserRepositoryTest.java"
    assert step2.operation_type == OperationType.ADD_REGRESSION_TEST
    assert "step-1" in step2.dependencies

    assert plan.confidence == 0.96
    assert plan.requires_human_review is False

def test_planner_secret_remediation_generates_config_step():
    finding = FindingContext(
        finding_id="find-secret-01",
        rule_id="gitleaks.aws.secret",
        title="Hardcoded AWS Access Key",
        severity="CRITICAL",
        scanner="gitleaks",
        file_path="src/main/java/AwsClient.java"
    )
    req = WorkflowRequest(workspace_path="C:/Project", finding=finding)
    ctx = WorkflowContext("wf-sec-plan", req, Path("C:/Project"))
    ctx.retrieved_context = {
        "findingContext": {
            "affectedFile": "src/main/java/AwsClient.java",
            "containingSymbol": "initClient"
        },
        "retrievedItems": [
            {"file_path": "src/main/java/AwsClient.java", "relevance": "DIRECT_VULNERABILITY", "score": 1.0},
            {"file_path": "application.yml", "relevance": "RELEVANT_CONFIG", "score": 0.65}
        ]
    }

    analysis = AnalysisResponse(
        finding_id="find-secret-01",
        root_cause="Hardcoded credential in source file.",
        vulnerability_explanation="Static secret checked into repository.",
        attack_scenario="Credential theft from repository history.",
        technical_impact="Cloud service compromise",
        business_impact="Data breach",
        confidence_score=0.99,
        confidence_assessment="VERY_HIGH",
        recommended_fix="Replace with System.getenv('AWS_KEY').",
        affected_files=["src/main/java/AwsClient.java"],
        proposed_changes_summary="Replace secret with environment variable lookup.",
        analysis_timestamp="2026-11-15T00:00:00Z"
    )

    plan = RemediationPlanner.create_remediation_plan(ctx, analysis)

    op_types = [s.operation_type for s in plan.implementation_steps]
    assert OperationType.MODIFY_CONFIGURATION in op_types
    assert "application.yml" in plan.target_files
    # Critical findings require human review
    assert plan.requires_human_review is True

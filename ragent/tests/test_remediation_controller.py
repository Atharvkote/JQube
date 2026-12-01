import pytest
from pathlib import Path
from app.workflow.context import WorkflowContext, WorkflowStateManager
from app.schemas.workflow import (
    WorkflowRequest, ExecutionRequest, ImplementationStep, OperationType,
    ExecutionStatus, RemediationPlan
)
from app.schemas.analysis import FindingContext
from app.schemas.generation import PatchGenerationResult, GenerationStatus
from app.schemas.verification_feedback import (
    VerificationFeedback, FeedbackCategory, VerificationStatus,
    FailureContext, RemediationState, RemediationAttemptRecord
)
from app.verification.remediation_controller import RemediationController
from app.verification.feedback_store import FeedbackStore

@pytest.fixture
def java_workspace(tmp_path: Path):
    src = tmp_path / "src" / "main" / "java" / "net" / "jqube"
    src.mkdir(parents=True)
    java_file = src / "UserService.java"
    java_file.write_text("""package net.jqube;
import java.sql.Connection;
import java.sql.Statement;
import java.sql.ResultSet;

public class UserService {
    private Connection conn;

    public void findUser(String username) throws Exception {
        Statement stmt = conn.createStatement();
        String sql = "SELECT * FROM users WHERE name = '" + username + "'";
        ResultSet rs = stmt.executeQuery(sql);
    }
}
""", encoding="utf-8")

    test_dir = tmp_path / "src" / "test" / "java" / "net" / "jqube"
    test_dir.mkdir(parents=True)
    test_file = test_dir / "UserServiceTest.java"
    test_file.write_text("""package net.jqube;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

public class UserServiceTest {
    @Test
    public void testFindUser() {
        assertTrue(true);
    }
}
""", encoding="utf-8")
    return tmp_path

@pytest.fixture
def active_workflow(java_workspace: Path):
    WorkflowStateManager.clear()
    FeedbackStore.clear()
    finding = FindingContext(
        finding_id="find-ctrl-01",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserService.java",
        line_number=11
    )
    req = WorkflowRequest(
        workspace_path=str(java_workspace),
        finding=finding,
        commit_sha="commit-ctrl-1",
        model_provider="heuristic"
    )
    ctx = WorkflowContext("wf-ctrl-01", req, java_workspace)
    ctx.base_commit_sha = "commit-ctrl-1"
    
    ctx.execution_request = ExecutionRequest(
        execution_id="exec-ctrl-01",
        workflow_id="wf-ctrl-01",
        plan_id="plan-ctrl-1",
        repository_root=str(java_workspace),
        target_files=["src/main/java/net/jqube/UserService.java"],
        execution_status=ExecutionStatus.READY,
        readiness_notes="Ready for execution",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Modify findUser method to use PreparedStatement",
                target_file="src/main/java/net/jqube/UserService.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                target_symbol="findUser",
                expected_change="Use PreparedStatement with query parameters",
                rationale="Mitigate SQL injection"
            )
        ]
    )

    ctx.remediation_plan = RemediationPlan(
        plan_id="plan-ctrl-1",
        workflow_id="wf-ctrl-01",
        finding_id="find-ctrl-01",
        objective="Mitigate SQL injection",
        root_cause_summary="Direct concatenation of user parameter into SQL query",
        proposed_strategy="Use PreparedStatement",
        implementation_steps=ctx.execution_request.implementation_steps,
        target_files=["src/main/java/net/jqube/UserService.java"],
        expected_behavior="Queries are parameterized safely"
    )

    ctx.patch_generation_result = PatchGenerationResult(
        generation_id="gen-ctrl-01",
        workflow_id="wf-ctrl-01",
        execution_id="exec-ctrl-01",
        finding_id="find-ctrl-01",
        base_commit_sha="commit-ctrl-1",
        generation_status=GenerationStatus.COMPLETED,
        changed_files=["src/main/java/net/jqube/UserService.java"],
        patch_hash="patch-hash-01",
        created_at="2026-11-15T00:00:00Z"
    )
    ctx.remediation_history = []
    WorkflowStateManager.register(ctx)
    return ctx

def make_feedback(**kwargs) -> VerificationFeedback:
    fid = kwargs.get("feedback_id", "fb-test")
    defaults = {
        "feedback_id": fid,
        "idempotency_key": kwargs.get("idempotency_key", f"idem-{fid}"),
        "workflow_id": "wf-ctrl-01",
        "finding_id": "find-ctrl-01",
        "generation_id": "gen-ctrl-01",
        "patch_hash": "patch-hash-01",
        "base_commit_sha": "commit-ctrl-1",
        "verification_attempt_id": kwargs.get("verification_attempt_id", f"v-att-{fid}"),
        "verification_status": VerificationStatus.FAILED,
        "feedback_category": FeedbackCategory.SECURITY_RESCAN_FINDING,
        "summary": "Verification feedback",
        "created_at": "2026-11-15T00:00:00Z",
    }
    defaults.update(kwargs)
    return VerificationFeedback(**defaults)

@pytest.mark.asyncio
async def test_retry_budget_exhaustion(active_workflow: WorkflowContext):
    # Pre-populate history with 3 attempts
    for i in range(1, 4):
        active_workflow.remediation_history.append(
            RemediationAttemptRecord(
                attempt_number=i,
                generation_id=f"gen-0{i}",
                patch_hash=f"hash-0{i}",
                created_at="2026-11-15T00:00:00Z"
            )
        )

    feedback = make_feedback(feedback_id="fb-exhausted")
    decision = await RemediationController.process_feedback(
        active_workflow.workflow_id, feedback, max_attempts=3
    )

    assert decision.remediation_status == RemediationState.RETRY_EXHAUSTED
    assert decision.action_taken == "BUDGET_EXHAUSTED"
    assert decision.blocking is True
    assert active_workflow.remediation_status == RemediationState.RETRY_EXHAUSTED

@pytest.mark.asyncio
async def test_non_code_feedback_passed(active_workflow: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-passed",
        verification_status=VerificationStatus.PASSED,
        feedback_category=FeedbackCategory.VERIFICATION_PASSED,
        summary="All builds, security rescans, and tests passed."
    )
    decision = await RemediationController.process_feedback(
        active_workflow.workflow_id, feedback
    )

    assert decision.remediation_status == RemediationState.VERIFICATION_PASSED_REPORTED
    assert decision.action_taken == "VERIFICATION_CONFIRMED"
    assert decision.blocking is False
    assert decision.candidate_patch_result is None
    assert active_workflow.remediation_status == RemediationState.VERIFICATION_PASSED_REPORTED
    # Context patch remains untouched
    assert active_workflow.patch_generation_result.patch_hash == "patch-hash-01"

@pytest.mark.asyncio
async def test_non_code_feedback_incomplete(active_workflow: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-incomp",
        verification_status=VerificationStatus.ERROR,
        feedback_category=FeedbackCategory.VERIFICATION_INCOMPLETE,
        failure_context=FailureContext(message="Docker daemon connection timeout")
    )
    decision = await RemediationController.process_feedback(
        active_workflow.workflow_id, feedback
    )

    assert decision.remediation_status == RemediationState.BLOCKED
    assert decision.action_taken == "AWAIT_INFRASTRUCTURE"
    assert decision.blocking is True
    assert decision.candidate_patch_result is None
    assert active_workflow.remediation_status == RemediationState.BLOCKED

@pytest.mark.asyncio
async def test_stale_feedback_handling(active_workflow: WorkflowContext):
    # Workflow evolved to patch-hash-02
    active_workflow.patch_generation_result.patch_hash = "patch-hash-02"
    active_workflow.patch_generation_result.generation_id = "gen-ctrl-02"
    active_workflow.remediation_history.append(
        RemediationAttemptRecord(
            attempt_number=1,
            generation_id="gen-ctrl-01",
            patch_hash="patch-hash-01",
            created_at="2026-11-15T00:00:00Z"
        )
    )

    # Feedback targeting older patch-hash-01 arrives
    feedback = make_feedback(
        feedback_id="fb-stale",
        generation_id="gen-ctrl-01",
        patch_hash="patch-hash-01"
    )
    decision = await RemediationController.process_feedback(
        active_workflow.workflow_id, feedback
    )

    assert decision.remediation_status == RemediationState.STALE_FEEDBACK
    assert decision.action_taken == "REJECT_STALE_FEEDBACK"
    assert decision.blocking is False
    # History must NOT have grown
    assert len(active_workflow.remediation_history) == 1

def test_cancel_remediation(active_workflow: WorkflowContext):
    success = RemediationController.cancel_remediation(active_workflow.workflow_id)
    assert success is True
    assert active_workflow.remediation_status == RemediationState.CANCELLED

    # Cancelling again returns False
    assert RemediationController.cancel_remediation(active_workflow.workflow_id) is False

def test_status_and_history_getters(active_workflow: WorkflowContext):
    status = RemediationController.get_remediation_status(active_workflow.workflow_id)
    assert status.workflow_id == active_workflow.workflow_id
    assert status.current_generation_id == "gen-ctrl-01"
    assert status.current_patch_hash == "patch-hash-01"
    assert status.attempts_used == 0
    assert status.max_attempts == 3
    assert status.is_terminal is False

    history = RemediationController.get_remediation_history(active_workflow.workflow_id)
    assert history.workflow_id == active_workflow.workflow_id
    assert history.attempts_used == 0
    assert len(history.attempts) == 0

@pytest.mark.asyncio
async def test_successful_correction_cycle(active_workflow: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-sqli-rescan",
        feedback_category=FeedbackCategory.SECURITY_RESCAN_FINDING,
        failure_context=FailureContext(
            rule_id="java.sql.sqli",
            message="SQL injection unmitigated: user input concatenated into query string",
            affected_file="src/main/java/net/jqube/UserService.java",
            line_number=11
        ),
        affected_files=["src/main/java/net/jqube/UserService.java"]
    )

    decision = await RemediationController.process_feedback(
        active_workflow.workflow_id, feedback, model_provider="heuristic"
    )

    assert decision.remediation_status == RemediationState.READY_FOR_VERIFICATION
    assert decision.action_taken == "CORRECTED_AND_REVIEWED"
    assert decision.blocking is False
    assert decision.candidate_patch_result is not None
    assert decision.candidate_review_result is not None

    # New patch has distinct generation_id and patch_hash
    assert decision.candidate_patch_result.generation_id != "gen-ctrl-01"
    assert decision.candidate_patch_result.patch_hash != "patch-hash-01"
    assert len(decision.candidate_patch_result.patch_hash) == 64

    # History recorded attempt
    assert len(active_workflow.remediation_history) == 1
    attempt = active_workflow.remediation_history[0]
    assert attempt.attempt_number == 1
    assert attempt.feedback_category == FeedbackCategory.SECURITY_RESCAN_FINDING
    assert attempt.resulting_patch_hash == decision.candidate_patch_result.patch_hash

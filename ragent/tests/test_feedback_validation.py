import pytest
from pathlib import Path
from app.workflow.context import WorkflowContext, WorkflowStateManager
from app.schemas.workflow import WorkflowRequest
from app.schemas.analysis import FindingContext
from app.schemas.generation import PatchGenerationResult, GenerationStatus
from app.schemas.verification_feedback import (
    VerificationFeedback, FeedbackCategory, VerificationStatus,
    FailureContext, RemediationDecision, RemediationState, RemediationAttemptRecord
)
from app.verification.feedback_validator import FeedbackValidator
from app.verification.feedback_store import FeedbackStore

@pytest.fixture
def workflow_context(tmp_path: Path):
    WorkflowStateManager.clear()
    finding = FindingContext(
        finding_id="find-val-01",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/Service.java"
    )
    req = WorkflowRequest(
        workspace_path=str(tmp_path),
        finding=finding,
        model_provider="heuristic"
    )
    ctx = WorkflowContext("wf-val-01", req, tmp_path)
    ctx.base_commit_sha = "abc123commit"
    ctx.patch_generation_result = PatchGenerationResult(
        generation_id="gen-val-01",
        workflow_id="wf-val-01",
        execution_id="exec-val-01",
        finding_id="find-val-01",
        base_commit_sha="abc123commit",
        generation_status=GenerationStatus.COMPLETED,
        changed_files=["src/main/java/Service.java"],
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
        "idempotency_key": kwargs.get("idempotency_key", f"idem-key-{fid}"),
        "workflow_id": "wf-val-01",
        "finding_id": "find-val-01",
        "generation_id": "gen-val-01",
        "patch_hash": "patch-hash-01",
        "base_commit_sha": "abc123commit",
        "verification_attempt_id": "v-att-01",
        "verification_status": VerificationStatus.FAILED,
        "feedback_category": FeedbackCategory.BUILD_FAILURE,
        "summary": "Verification feedback summary",
        "created_at": "2026-11-15T00:00:00Z",
    }
    defaults.update(kwargs)
    return VerificationFeedback(**defaults)

def test_valid_feedback_build_failure(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-001",
        feedback_category=FeedbackCategory.BUILD_FAILURE,
        failure_context=FailureContext(
            message="Compilation failed at Service.java:42",
            affected_file="src/main/java/Service.java",
            line_number=42
        ),
        affected_files=["src/main/java/Service.java"]
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is True
    assert code is None
    assert msg is None

def test_valid_feedback_test_failure(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-002",
        feedback_category=FeedbackCategory.REGRESSION_TEST_FAILURE,
        failure_context=FailureContext(
            message="ServiceTest.testQuery failed: expected 1 but got 0",
            affected_file="src/test/java/ServiceTest.java"
        ),
        affected_files=["src/test/java/ServiceTest.java"]
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is True

def test_valid_feedback_security_failure(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-003",
        feedback_category=FeedbackCategory.SECURITY_RESCAN_FINDING,
        failure_context=FailureContext(
            rule_id="java.sql.sqli",
            message="SQL injection remains unmitigated on line 45",
            affected_file="src/main/java/Service.java",
            line_number=45
        ),
        affected_files=["src/main/java/Service.java"]
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is True

def test_payload_oversized_rejection(workflow_context: WorkflowContext):
    # Construct feedback with large affected_files list exceeding 1MB payload
    huge_files = [f"src/main/java/com/example/package_name_{i}/SubServiceTestFileNumber{i}.java" for i in range(20000)]
    feedback = make_feedback(
        feedback_id="fb-huge",
        affected_files=huge_files
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is False
    assert code == "PAYLOAD_OVERSIZED"
    assert "exceeds maximum size" in msg

def test_unsafe_path_absolute(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-unsafe-1",
        affected_files=["/etc/passwd"]
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is False
    assert code == "UNSAFE_PATH"
    assert "Absolute paths are forbidden" in msg

def test_unsafe_path_traversal(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-unsafe-2",
        affected_files=["src/main/java/../../secret.key"]
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is False
    assert code == "UNSAFE_PATH"
    assert "Path traversal" in msg

def test_unsafe_path_git_dir(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-unsafe-3",
        affected_files=[".git/config"]
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is False
    assert code == "UNSAFE_PATH"
    assert "Forbidden system or git directory" in msg

def test_revision_mismatch_base_commit(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-mismatch-1",
        base_commit_sha="wrong-commit-sha"
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is False
    assert code == "COMMIT_MISMATCH"

def test_revision_mismatch_finding_id(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-mismatch-2",
        finding_id="different-finding-id"
    )
    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is False
    assert code == "FINDING_MISMATCH"

def test_stale_feedback_detection(workflow_context: WorkflowContext):
    workflow_context.patch_generation_result.patch_hash = "patch-hash-02"
    workflow_context.patch_generation_result.generation_id = "gen-val-02"
    workflow_context.remediation_history.append(
        RemediationAttemptRecord(
            attempt_number=1,
            generation_id="gen-val-01",
            patch_hash="patch-hash-01",
            created_at="2026-11-15T00:00:00Z"
        )
    )

    feedback = make_feedback(
        feedback_id="fb-stale-01",
        generation_id="gen-val-01",
        patch_hash="patch-hash-01"
    )

    valid, code, msg = FeedbackValidator.validate_feedback(feedback, workflow_context)
    assert valid is False
    assert code in ("STALE_FEEDBACK", "STALE_PATCH_HASH")

def test_idempotency_caching(workflow_context: WorkflowContext):
    feedback = make_feedback(
        feedback_id="fb-idem-01",
        idempotency_key="idempotency-key-12345",
        verification_status=VerificationStatus.PASSED,
        feedback_category=FeedbackCategory.VERIFICATION_PASSED
    )

    # Initial check: no cached decision
    assert FeedbackStore.get_idempotent_decision(feedback) is None

    # Record decision
    decision = RemediationDecision(
        workflow_id="wf-val-01",
        feedback_id="fb-idem-01",
        remediation_status=RemediationState.VERIFICATION_PASSED_REPORTED,
        action_taken="NO_ACTION_REQUIRED",
        attempt_number=1,
        max_attempts=3,
        notes="All verification checks passed.",
        blocking=False
    )
    FeedbackStore.record_decision(feedback, decision, workflow_context)

    # Lookup by idempotency_key
    cached = FeedbackStore.get_idempotent_decision(feedback)
    assert cached is not None
    assert cached.remediation_status == RemediationState.VERIFICATION_PASSED_REPORTED
    assert cached.action_taken == "NO_ACTION_REQUIRED"

    # Also lookup via duplicate feedback without explicit idempotency_key
    feedback_no_key = make_feedback(
        feedback_id="fb-idem-02",
        idempotency_key="diff-key",
        verification_attempt_id="v-att-01",
        verification_status=VerificationStatus.PASSED,
        feedback_category=FeedbackCategory.VERIFICATION_PASSED
    )
    cached2 = FeedbackStore.get_idempotent_decision(feedback_no_key)
    assert cached2 is not None
    assert cached2.workflow_id == "wf-val-01"

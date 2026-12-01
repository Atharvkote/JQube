import pytest
from app.schemas.verification_feedback import (
    VerificationFeedback, FeedbackCategory, VerificationStatus,
    FailureContext, RemediationAttemptRecord
)
from app.schemas.review import ReviewerType, ReviewSeverity
from app.verification.feedback_normalizer import FeedbackNormalizer
from app.verification.failure_classifier import FailureClassifier
from app.verification.root_cause_analyzer import RootCauseAnalyzer
from app.verification.correction_planner import CorrectionPlanner
from app.verification.feedback_analyzer import FeedbackAnalyzer

def make_feedback(**kwargs) -> VerificationFeedback:
    fid = kwargs.get("feedback_id", "fb-test")
    defaults = {
        "feedback_id": fid,
        "idempotency_key": f"idem-{fid}",
        "workflow_id": "wf-test-01",
        "finding_id": "find-test-01",
        "generation_id": "gen-test-01",
        "patch_hash": "hash-01",
        "base_commit_sha": "abc123commit",
        "verification_attempt_id": "v-att-01",
        "verification_status": VerificationStatus.FAILED,
        "feedback_category": FeedbackCategory.BUILD_FAILURE,
        "summary": "Verification feedback summary",
        "created_at": "2026-11-15T00:00:00Z",
    }
    defaults.update(kwargs)
    return VerificationFeedback(**defaults)

def test_classify_compilation_failure_with_symbol():
    compiler_out = (
        "[ERROR] /path/to/src/main/java/Service.java:[42,18] "
        "cannot find symbol variable unknownHelperMethod\n"
        "  location: class net.jqube.Service"
    )
    feedback = make_feedback(
        feedback_category=FeedbackCategory.COMPILATION_FAILURE,
        failure_context=FailureContext(
            message="Compilation failed",
            compiler_output=compiler_out,
            affected_file="src/main/java/Service.java"
        )
    )
    classification = FailureClassifier.classify_failure(feedback)
    assert classification.primary_category == FeedbackCategory.COMPILATION_FAILURE
    assert classification.is_actionable is True
    assert classification.requires_code_change is True
    assert classification.affected_symbol == "unknownHelperMethod"
    assert classification.affected_file == "src/main/java/Service.java"
    assert classification.failure_fingerprint is not None

def test_classify_regression_test_failure():
    feedback = make_feedback(
        feedback_category=FeedbackCategory.REGRESSION_TEST_FAILURE,
        failure_context=FailureContext(
            message="AssertionError: expected <200> but was <403>",
            test_name="testAdminAccessAllowed",
            test_class="AuthSecurityTests",
            affected_file="src/test/java/AuthSecurityTests.java"
        )
    )
    classification = FailureClassifier.classify_failure(feedback)
    assert classification.primary_category == FeedbackCategory.REGRESSION_TEST_FAILURE
    assert classification.is_actionable is True
    assert classification.requires_code_change is True
    assert classification.affected_symbol == "testAdminAccessAllowed"
    assert "testAdminAccessAllowed" in classification.root_cause_summary
    assert "without weakening the test" in classification.recommended_action

def test_classify_security_rescan_finding():
    feedback = make_feedback(
        feedback_category=FeedbackCategory.SECURITY_RESCAN_FINDING,
        failure_context=FailureContext(
            rule_id="java.sql.sqli",
            cwe_id="CWE-89",
            message="SQL query constructed via string concatenation persists",
            affected_file="src/main/java/UserRepository.java",
            line_number=55
        )
    )
    classification = FailureClassifier.classify_failure(feedback)
    assert classification.primary_category == FeedbackCategory.SECURITY_RESCAN_FINDING
    assert classification.is_actionable is True
    assert classification.requires_code_change is True
    assert "java.sql.sqli" in classification.root_cause_summary

def test_classify_secret_detection():
    feedback = make_feedback(
        feedback_category=FeedbackCategory.SECRET_DETECTION,
        failure_context=FailureContext(
            message="Generic High Entropy Secret detected in patch",
            affected_file="src/main/java/Config.java"
        )
    )
    classification = FailureClassifier.classify_failure(feedback)
    assert classification.is_actionable is True
    assert classification.requires_code_change is True
    assert "Hardcoded credential" in classification.root_cause_summary
    assert "externalize" in classification.recommended_action

def test_classify_verification_passed():
    feedback = make_feedback(
        verification_status=VerificationStatus.PASSED,
        feedback_category=FeedbackCategory.VERIFICATION_PASSED,
        summary="All builds, security rescans, and regression tests passed successfully."
    )
    classification = FailureClassifier.classify_failure(feedback)
    assert classification.primary_category == FeedbackCategory.VERIFICATION_PASSED
    assert classification.is_actionable is False
    assert classification.requires_code_change is False
    assert classification.failure_fingerprint == "passed"
    assert "Retain candidate patch" in classification.recommended_action

def test_classify_verification_incomplete_timeout():
    feedback = make_feedback(
        verification_status=VerificationStatus.ERROR,
        feedback_category=FeedbackCategory.VERIFICATION_INCOMPLETE,
        failure_context=FailureContext(
            message="Verification worker timed out after 300s waiting for docker container"
        )
    )
    classification = FailureClassifier.classify_failure(feedback)
    assert classification.primary_category == FeedbackCategory.VERIFICATION_INCOMPLETE
    assert classification.is_actionable is False
    assert classification.requires_code_change is False
    assert classification.failure_fingerprint == "incomplete"
    assert "Wait for infrastructure recovery" in classification.recommended_action

def test_historical_context_weighting_persisted():
    feedback = make_feedback(
        feedback_category=FeedbackCategory.SECURITY_RESCAN_FINDING,
        failure_context=FailureContext(
            rule_id="java.sql.sqli",
            message="SQL injection remains unmitigated on line 42",
            affected_file="src/main/java/Service.java"
        )
    )
    classification = FailureClassifier.classify_failure(feedback)
    
    # Previous attempt had exact same fingerprint
    history = [
        RemediationAttemptRecord(
            attempt_number=1,
            generation_id="gen-001",
            patch_hash="hash-001",
            feedback_category=FeedbackCategory.SECURITY_RESCAN_FINDING,
            failure_fingerprint=classification.failure_fingerprint,
            created_at="2026-11-15T00:00:00Z"
        )
    ]
    persisted, new_fail, hypothesis = RootCauseAnalyzer.analyze_attempt_history(classification, history)
    assert persisted is True
    assert new_fail is False
    assert "REPEATED FAILURE" in hypothesis
    assert "Deep structural or interface adjustments required" in hypothesis

def test_historical_context_weighting_new_regression():
    feedback = make_feedback(
        feedback_category=FeedbackCategory.REGRESSION_TEST_FAILURE,
        failure_context=FailureContext(
            message="testEmptyInput failed",
            test_name="testEmptyInput",
            affected_file="src/test/java/ServiceTest.java"
        )
    )
    classification = FailureClassifier.classify_failure(feedback)

    # Previous attempt was a SECURITY_RESCAN_FINDING
    history = [
        RemediationAttemptRecord(
            attempt_number=1,
            generation_id="gen-001",
            patch_hash="hash-001",
            feedback_category=FeedbackCategory.SECURITY_RESCAN_FINDING,
            failure_fingerprint="fp-security-prior",
            created_at="2026-11-15T00:00:00Z"
        )
    ]
    persisted, new_fail, hypothesis = RootCauseAnalyzer.analyze_attempt_history(classification, history)
    assert persisted is False
    assert new_fail is True
    assert "NEW REGRESSION INTRODUCED" in hypothesis
    assert "Ensure both original fix and newly broken constraint are jointly satisfied" in hypothesis

def test_feedback_normalizer_secret_redaction_and_paths():
    feedback = make_feedback(
        affected_files=["src\\main\\java\\Service.java", "src\\test\\java\\ServiceTest.java"],
        failure_context=FailureContext(
            message="Failed with token ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890 in header",
            stack_trace="Exception at line 10 with key AKIAIOSFODNN7EXAMPLE secret",
            affected_file="src\\main\\java\\Service.java"
        )
    )
    normalized = FeedbackNormalizer.normalize_feedback(feedback)
    assert normalized.affected_files == ["src/main/java/Service.java", "src/test/java/ServiceTest.java"]
    assert normalized.failure_context.affected_file == "src/main/java/Service.java"
    assert "ghp_" not in normalized.failure_context.message
    assert "[REDACTED_SECRET]" in normalized.failure_context.message or "[REDACTED" in normalized.failure_context.message
    assert "AKIA" not in normalized.failure_context.stack_trace

def test_correction_planner_generates_instructions_and_constraints():
    feedback = make_feedback(
        feedback_category=FeedbackCategory.REGRESSION_TEST_FAILURE,
        failure_context=FailureContext(
            message="Assertion failure",
            test_name="testValidateUser",
            affected_file="src/main/java/UserService.java"
        )
    )
    classification = FailureClassifier.classify_failure(feedback)
    hypothesis = "NEW REGRESSION: NullPointerException introduced"
    instructions = CorrectionPlanner.plan_corrections(feedback, classification, hypothesis)

    assert len(instructions) == 1
    instr = instructions[0]
    assert instr.reviewer_type == ReviewerType.FUNCTIONAL
    assert instr.severity == ReviewSeverity.HIGH
    assert instr.affected_file == "src/main/java/UserService.java"
    assert instr.affected_symbol == "testValidateUser"
    assert any("Do not weaken, disable, or delete regression tests" in c for c in instr.constraints)
    assert any("Preserve all existing unaffected public APIs" in c for c in instr.constraints)

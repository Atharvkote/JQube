import pytest
from app.schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, PatchReviewStatus,
    ReviewFinding, ReviewerResult
)
from app.review.review_policy import ReviewPolicy
from app.review.review_aggregator import ReviewAggregator

def make_reviewer_result(
    reviewer_type: ReviewerType,
    status: ReviewerStatus = ReviewerStatus.PASSED,
    findings=None
) -> ReviewerResult:
    return ReviewerResult(
        reviewer_type=reviewer_type,
        status=status,
        findings=findings or [],
        summary=f"{reviewer_type.value} result",
        reviewed_files=["src/Main.java"],
        review_started_at="2026-11-15T00:00:00Z",
        review_completed_at="2026-11-15T00:00:01Z"
    )

def make_finding(
    reviewer_type: ReviewerType,
    severity: ReviewSeverity,
    blocking: bool = True
) -> ReviewFinding:
    return ReviewFinding(
        finding_id=f"f-{reviewer_type.value}",
        reviewer_type=reviewer_type,
        category="DEFECT",
        severity=severity,
        title="Test Defect",
        description="Defect description",
        affected_file="src/Main.java",
        reasoning="Reasoning",
        recommended_correction="Fix it",
        blocking=blocking
    )

def test_aggregation_all_pass_approved_for_verification():
    policy = ReviewPolicy()
    results = [
        make_reviewer_result(ReviewerType.SECURITY),
        make_reviewer_result(ReviewerType.FUNCTIONAL),
        make_reviewer_result(ReviewerType.COMPATIBILITY),
        make_reviewer_result(ReviewerType.CODE_QUALITY),
        make_reviewer_result(ReviewerType.TEST_QUALITY),
    ]

    status, all_findings, blocking, non_blocking, corrections = ReviewAggregator.aggregate(results, policy)

    assert status == PatchReviewStatus.APPROVED_FOR_VERIFICATION
    assert len(all_findings) == 0
    assert len(blocking) == 0
    assert len(corrections) == 0

def test_aggregation_critical_finding_yields_rejected():
    policy = ReviewPolicy()
    crit_finding = make_finding(ReviewerType.SECURITY, ReviewSeverity.CRITICAL, blocking=True)
    results = [
        make_reviewer_result(ReviewerType.SECURITY, ReviewerStatus.REJECTED, [crit_finding]),
        make_reviewer_result(ReviewerType.FUNCTIONAL),
        make_reviewer_result(ReviewerType.COMPATIBILITY),
        make_reviewer_result(ReviewerType.CODE_QUALITY),
        make_reviewer_result(ReviewerType.TEST_QUALITY),
    ]

    status, all_findings, blocking, non_blocking, corrections = ReviewAggregator.aggregate(results, policy)

    assert status == PatchReviewStatus.REJECTED
    assert len(blocking) == 1
    assert len(corrections) == 1
    assert corrections[0].severity == ReviewSeverity.CRITICAL

def test_aggregation_high_blocking_yields_requires_changes():
    policy = ReviewPolicy()
    high_finding = make_finding(ReviewerType.TEST_QUALITY, ReviewSeverity.HIGH, blocking=True)
    results = [
        make_reviewer_result(ReviewerType.SECURITY),
        make_reviewer_result(ReviewerType.FUNCTIONAL),
        make_reviewer_result(ReviewerType.COMPATIBILITY),
        make_reviewer_result(ReviewerType.CODE_QUALITY),
        make_reviewer_result(ReviewerType.TEST_QUALITY, ReviewerStatus.REJECTED, [high_finding]),
    ]

    status, all_findings, blocking, non_blocking, corrections = ReviewAggregator.aggregate(results, policy)

    assert status == PatchReviewStatus.REQUIRES_CHANGES
    assert len(blocking) == 1
    assert len(corrections) == 1
    assert corrections[0].reviewer_type == ReviewerType.TEST_QUALITY

def test_aggregation_missing_mandatory_reviewer_yields_inconclusive():
    policy = ReviewPolicy()
    # Missing TEST_QUALITY
    results = [
        make_reviewer_result(ReviewerType.SECURITY),
        make_reviewer_result(ReviewerType.FUNCTIONAL),
        make_reviewer_result(ReviewerType.COMPATIBILITY),
        make_reviewer_result(ReviewerType.CODE_QUALITY),
    ]

    status, _, _, _, _ = ReviewAggregator.aggregate(results, policy)
    assert status == PatchReviewStatus.INCONCLUSIVE

def test_aggregation_reviewer_failure_yields_failed():
    policy = ReviewPolicy()
    results = [
        make_reviewer_result(ReviewerType.SECURITY),
        make_reviewer_result(ReviewerType.FUNCTIONAL, ReviewerStatus.FAILED),
        make_reviewer_result(ReviewerType.COMPATIBILITY),
        make_reviewer_result(ReviewerType.CODE_QUALITY),
        make_reviewer_result(ReviewerType.TEST_QUALITY),
    ]

    status, _, _, _, _ = ReviewAggregator.aggregate(results, policy)
    assert status == PatchReviewStatus.FAILED

def test_aggregation_non_blocking_warnings_approved_with_warnings():
    policy = ReviewPolicy(strict_mode=False)
    warn_finding = make_finding(ReviewerType.CODE_QUALITY, ReviewSeverity.LOW, blocking=False)
    results = [
        make_reviewer_result(ReviewerType.SECURITY),
        make_reviewer_result(ReviewerType.FUNCTIONAL),
        make_reviewer_result(ReviewerType.COMPATIBILITY),
        make_reviewer_result(ReviewerType.CODE_QUALITY, ReviewerStatus.PASSED_WITH_WARNINGS, [warn_finding]),
        make_reviewer_result(ReviewerType.TEST_QUALITY),
    ]

    status, all_findings, blocking, non_blocking, corrections = ReviewAggregator.aggregate(results, policy)

    assert status == PatchReviewStatus.APPROVED_WITH_WARNINGS
    assert len(blocking) == 0
    assert len(non_blocking) == 1
    assert len(corrections) == 0

def test_aggregation_strict_policy_rejects_warnings():
    policy = ReviewPolicy(strict_mode=True)
    warn_finding = make_finding(ReviewerType.CODE_QUALITY, ReviewSeverity.LOW, blocking=False)
    results = [
        make_reviewer_result(ReviewerType.SECURITY),
        make_reviewer_result(ReviewerType.FUNCTIONAL),
        make_reviewer_result(ReviewerType.COMPATIBILITY),
        make_reviewer_result(ReviewerType.CODE_QUALITY, ReviewerStatus.PASSED_WITH_WARNINGS, [warn_finding]),
        make_reviewer_result(ReviewerType.TEST_QUALITY),
    ]

    status, _, _, _, _ = ReviewAggregator.aggregate(results, policy)
    assert status == PatchReviewStatus.REQUIRES_CHANGES

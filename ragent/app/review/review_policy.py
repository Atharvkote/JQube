from typing import List, Set
from ..schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, PatchReviewStatus,
    ReviewFinding, ReviewerResult
)

class ReviewPolicy:
    """
    Versioned review acceptance and gating policy.
    Deterministic evaluation: a single positive reviewer cannot override
    critical or blocking defects found by specialized auditors.
    """

    POLICY_VERSION = "v1.0.0"

    MANDATORY_REVIEWERS: Set[ReviewerType] = {
        ReviewerType.SECURITY,
        ReviewerType.FUNCTIONAL,
        ReviewerType.COMPATIBILITY,
        ReviewerType.CODE_QUALITY,
        ReviewerType.TEST_QUALITY
    }

    def __init__(self, version: str = POLICY_VERSION, strict_mode: bool = False):
        self.version = version
        self.strict_mode = strict_mode

    def evaluate_decision(
        self,
        reviewer_results: List[ReviewerResult],
        findings: List[ReviewFinding]
    ) -> PatchReviewStatus:
        executed_types = {r.reviewer_type for r in reviewer_results}

        # 1. Mandatory Reviewers Check
        missing_mandatory = self.MANDATORY_REVIEWERS - executed_types
        if missing_mandatory:
            return PatchReviewStatus.INCONCLUSIVE

        # 2. Reviewer Failures
        if any(r.status == ReviewerStatus.FAILED for r in reviewer_results):
            return PatchReviewStatus.FAILED

        if any(r.status == ReviewerStatus.INCONCLUSIVE for r in reviewer_results):
            return PatchReviewStatus.INCONCLUSIVE

        # 3. Critical Severity Findings -> REJECTED
        critical_findings = [f for f in findings if f.severity == ReviewSeverity.CRITICAL and f.blocking]
        if critical_findings:
            return PatchReviewStatus.REJECTED

        # 4. High / Medium Blocking Findings -> REQUIRES_CHANGES
        high_blocking = [f for f in findings if f.severity == ReviewSeverity.HIGH and f.blocking]
        if high_blocking:
            return PatchReviewStatus.REQUIRES_CHANGES

        other_blocking = [f for f in findings if f.blocking]
        if other_blocking:
            return PatchReviewStatus.REQUIRES_CHANGES

        # 5. Non-blocking warnings
        warnings = [f for f in findings if f.severity in (ReviewSeverity.MEDIUM, ReviewSeverity.LOW, ReviewSeverity.INFO)]
        if warnings:
            if self.strict_mode:
                return PatchReviewStatus.REQUIRES_CHANGES
            return PatchReviewStatus.APPROVED_WITH_WARNINGS

        # 6. All clear -> APPROVED_FOR_VERIFICATION
        return PatchReviewStatus.APPROVED_FOR_VERIFICATION

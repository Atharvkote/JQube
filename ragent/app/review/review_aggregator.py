import uuid
from typing import List, Tuple
from ..schemas.review import (
    ReviewFinding, ReviewerResult, CorrectionInstruction,
    PatchReviewStatus
)
from .review_policy import ReviewPolicy

class ReviewAggregator:
    """
    Consolidates individual reviewer findings, builds actionable correction
    instructions, and applies deterministic gating policies.
    """

    @classmethod
    def aggregate(
        cls,
        reviewer_results: List[ReviewerResult],
        policy: ReviewPolicy
    ) -> Tuple[PatchReviewStatus, List[ReviewFinding], List[ReviewFinding], List[ReviewFinding], List[CorrectionInstruction]]:
        all_findings: List[ReviewFinding] = []

        for res in reviewer_results:
            all_findings.extend(res.findings)

        # Separate blocking vs non-blocking
        blocking = [f for f in all_findings if f.blocking]
        non_blocking = [f for f in all_findings if not f.blocking]

        # Build structured correction instructions for all blocking findings
        corrections: List[CorrectionInstruction] = []
        for bf in blocking:
            ci = CorrectionInstruction(
                finding_id=bf.finding_id,
                reviewer_type=bf.reviewer_type,
                severity=bf.severity,
                affected_file=bf.affected_file,
                affected_symbol=bf.affected_symbol,
                defect_explanation=bf.description,
                expected_correction=bf.recommended_correction,
                constraints=[
                    "Preserve all existing unaffected public APIs and caller contracts.",
                    "Ensure input parameters are strictly bound to query placeholders.",
                    "Do not swallow exceptions or leave empty assertion lambdas in tests."
                ]
            )
            corrections.append(ci)

        final_status = policy.evaluate_decision(reviewer_results, all_findings)
        return final_status, all_findings, blocking, non_blocking, corrections

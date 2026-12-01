from typing import List
from ..schemas.verification_feedback import (
    VerificationFeedback, FailureClassification
)
from ..schemas.review import CorrectionInstruction, ReviewerType, ReviewSeverity

class CorrectionPlanner:
    """
    Translates analyzed verification failures into structured correction instructions
    for the Phase 3 PatchGenerationEngine.
    """

    @classmethod
    def plan_corrections(
        cls,
        feedback: VerificationFeedback,
        classification: FailureClassification,
        hypothesis: str
    ) -> List[CorrectionInstruction]:
        if not classification.requires_code_change:
            return []

        affected_file = classification.affected_file or (
            feedback.affected_files[0] if feedback.affected_files else "unknown"
        )
        affected_symbol = classification.affected_symbol
        cat = classification.primary_category

        # Map to ReviewerType
        if cat.value in ("SECURITY_RESCAN_FINDING", "SECRET_DETECTION", "DEPENDENCY_VULNERABILITY"):
            reviewer_type = ReviewerType.SECURITY
            severity = ReviewSeverity.HIGH
        elif cat.value in ("COMPILATION_FAILURE", "BUILD_FAILURE", "PATCH_APPLICATION_FAILURE"):
            reviewer_type = ReviewerType.COMPATIBILITY
            severity = ReviewSeverity.HIGH
        elif cat.value == "REGRESSION_TEST_FAILURE":
            reviewer_type = ReviewerType.FUNCTIONAL
            severity = ReviewSeverity.HIGH
        else:
            reviewer_type = ReviewerType.CODE_QUALITY
            severity = ReviewSeverity.MEDIUM

        constraints = [
            "Preserve all existing unaffected public APIs and caller contracts.",
            "Do not weaken, disable, or delete regression tests to pass verification.",
            "Ensure query parameters are bound to placeholders using PreparedStatement."
        ]

        # Specific constraints depending on failure
        if cat.value == "SECRET_DETECTION":
            constraints.append("Never commit raw credentials; use environment variable placeholders.")
        elif cat.value == "REGRESSION_TEST_FAILURE":
            constraints.append("Adjust method implementation to satisfy test assertion without changing test expectations.")

        ci = CorrectionInstruction(
            finding_id=feedback.finding_id,
            reviewer_type=reviewer_type,
            severity=severity,
            affected_file=affected_file,
            affected_symbol=affected_symbol,
            defect_explanation=hypothesis,
            expected_correction=classification.recommended_action,
            constraints=constraints
        )

        return [ci]

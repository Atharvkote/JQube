from typing import List, Tuple
from ..schemas.verification_feedback import (
    FailureClassification, RemediationAttemptRecord
)

class RootCauseAnalyzer:
    """
    Correlates current verification failure with prior remediation attempts.
    Applies failure-context weighting to guide targeted correction planning.
    """

    @classmethod
    def analyze_attempt_history(
        cls,
        current_classification: FailureClassification,
        history: List[RemediationAttemptRecord]
    ) -> Tuple[bool, bool, str]:
        """
        Returns:
            (persisted_failure, new_failure_introduced, refined_hypothesis)
        """
        if not history:
            return False, False, current_classification.root_cause_summary

        last_attempt = history[-1]
        persisted = False
        new_failure = False

        if last_attempt.failure_fingerprint == current_classification.failure_fingerprint:
            persisted = True
            hypothesis = (
                f"REPEATED FAILURE: The previous correction attempt failed to resolve "
                f"{current_classification.primary_category.value}. "
                f"Deep structural or interface adjustments required rather than surface-level edit."
            )
        elif last_attempt.feedback_category != current_classification.primary_category:
            new_failure = True
            hypothesis = (
                f"NEW REGRESSION INTRODUCED: Previous issue ({last_attempt.feedback_category.value if last_attempt.feedback_category else 'previous'}) "
                f"led to a new failure category ({current_classification.primary_category.value}). "
                f"Ensure both original fix and newly broken constraint are jointly satisfied."
            )
        else:
            hypothesis = current_classification.root_cause_summary

        return persisted, new_failure, hypothesis

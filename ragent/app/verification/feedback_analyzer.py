from typing import List, Tuple
from ..schemas.verification_feedback import (
    VerificationFeedback, FailureClassification, RemediationAttemptRecord
)
from ..schemas.review import CorrectionInstruction
from .feedback_normalizer import FeedbackNormalizer
from .failure_classifier import FailureClassifier
from .root_cause_analyzer import RootCauseAnalyzer
from .correction_planner import CorrectionPlanner

class FeedbackAnalyzer:
    """
    Unified analyzer that normalizes feedback, classifies failures,
    applies historical context weighting, and plans actionable corrections.
    """

    @classmethod
    def analyze_and_plan(
        cls,
        raw_feedback: VerificationFeedback,
        history: List[RemediationAttemptRecord]
    ) -> Tuple[VerificationFeedback, FailureClassification, bool, bool, str, List[CorrectionInstruction]]:
        # 1. Normalize and redact
        normalized = FeedbackNormalizer.normalize_feedback(raw_feedback)

        # 2. Classify failure
        classification = FailureClassifier.classify_failure(normalized)

        # 3. Analyze attempt history
        persisted, new_failure, hypothesis = RootCauseAnalyzer.analyze_attempt_history(
            classification, history
        )

        # 4. Plan structured corrections
        corrections = CorrectionPlanner.plan_corrections(
            normalized, classification, hypothesis
        )

        return normalized, classification, persisted, new_failure, hypothesis, corrections

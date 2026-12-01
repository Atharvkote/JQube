from typing import Dict, List, Optional, Tuple
from ..schemas.verification_feedback import VerificationFeedback, RemediationDecision
from ..workflow.context import WorkflowContext

class FeedbackStore:
    """
    In-memory idempotency cache and verification feedback repository.
    Prevents duplicate processing and preserves complete feedback audit trails.
    """

    # Global in-memory cache: idempotency_key -> RemediationDecision
    _idempotency_cache: Dict[str, RemediationDecision] = {}
    _processed_attempts: Dict[Tuple[str, str], RemediationDecision] = {}

    @classmethod
    def get_idempotent_decision(cls, feedback: VerificationFeedback) -> Optional[RemediationDecision]:
        if feedback.idempotency_key and feedback.idempotency_key in cls._idempotency_cache:
            return cls._idempotency_cache[feedback.idempotency_key]

        attempt_key = (feedback.workflow_id, feedback.verification_attempt_id)
        if attempt_key in cls._processed_attempts:
            return cls._processed_attempts[attempt_key]

        return None

    @classmethod
    def record_decision(
        cls,
        feedback: VerificationFeedback,
        decision: RemediationDecision,
        ctx: Optional[WorkflowContext] = None
    ) -> None:
        if feedback.idempotency_key:
            cls._idempotency_cache[feedback.idempotency_key] = decision

        attempt_key = (feedback.workflow_id, feedback.verification_attempt_id)
        cls._processed_attempts[attempt_key] = decision

        if ctx:
            if not hasattr(ctx, "verification_feedback_history") or ctx.verification_feedback_history is None:
                ctx.verification_feedback_history = []
            ctx.verification_feedback_history.append(feedback)

        try:
            from ..database.repository import DatabaseWorkflowRepository
            DatabaseWorkflowRepository.save_feedback(feedback, decision)
            DatabaseWorkflowRepository.record_audit_event(
                feedback.workflow_id,
                "VERIFICATION_FEEDBACK_RECORDED",
                {
                    "feedback_id": feedback.feedback_id,
                    "status": feedback.verification_status.value if hasattr(feedback.verification_status, "value") else str(feedback.verification_status),
                    "action_taken": decision.action_taken
                }
            )
        except Exception:
            pass

    @classmethod
    def clear(cls) -> None:
        """For testing purposes."""
        cls._idempotency_cache.clear()
        cls._processed_attempts.clear()

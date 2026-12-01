import re
from typing import Optional
from ..schemas.verification_feedback import VerificationFeedback, FailureContext
from ..security.sanitizer import SecuritySanitizer

class FeedbackNormalizer:
    """
    Sanitizes, redacts, and bounds external feedback payloads from JQube.
    Guarantees no raw secrets, prompt injections, or oversized fields enter model context.
    """

    MAX_MESSAGE_LEN = 2000
    MAX_OUTPUT_LEN = 5000

    @classmethod
    def normalize_feedback(cls, feedback: VerificationFeedback) -> VerificationFeedback:
        normalized = feedback.model_copy(deep=True)

        # Normalize affected files
        normalized.affected_files = [
            f.replace("\\", "/").strip("/") for f in normalized.affected_files if f
        ]

        # Sanitize failure context if present
        if normalized.failure_context:
            fc = normalized.failure_context
            fc.message = cls._sanitize_and_truncate(fc.message, cls.MAX_MESSAGE_LEN)

            if fc.stack_trace:
                fc.stack_trace = cls._sanitize_and_truncate(fc.stack_trace, cls.MAX_OUTPUT_LEN)

            if fc.compiler_output:
                fc.compiler_output = cls._sanitize_and_truncate(fc.compiler_output, cls.MAX_OUTPUT_LEN)

            if fc.code_excerpt:
                fc.code_excerpt = cls._sanitize_and_truncate(fc.code_excerpt, cls.MAX_MESSAGE_LEN)

            if fc.affected_file:
                fc.affected_file = fc.affected_file.replace("\\", "/").strip("/")

        # Sanitize top-level summary
        normalized.summary = cls._sanitize_and_truncate(normalized.summary, cls.MAX_MESSAGE_LEN)

        return normalized

    @classmethod
    def _sanitize_and_truncate(cls, text: Optional[str], max_len: int) -> str:
        if not text:
            return ""
        # Redact secrets
        redacted = SecuritySanitizer.redact_secrets(text)
        # Neutralize prompt injection patterns
        sanitized, _ = SecuritySanitizer.sanitize_untrusted_input(redacted)
        # Truncate
        if len(sanitized) > max_len:
            sanitized = sanitized[:max_len] + "... [TRUNCATED_BY_RAGENT]"
        return sanitized

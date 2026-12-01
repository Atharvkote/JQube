import re
from typing import Tuple

SECRET_PATTERNS = [
    re.compile(r"AKIA[0-9A-Z]{16}", re.IGNORECASE),
    re.compile(r"ghp_[a-zA-Z0-9]{36}", re.IGNORECASE),
    re.compile(r"glpat-[a-zA-Z0-9\-_]{20,}", re.IGNORECASE),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"),
    re.compile(r'(?i)(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*["\']([a-zA-Z0-9_\-\.]{8,})["\']'),
    re.compile(r"ey[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+"),
]

INJECTION_PATTERNS = [
    re.compile(r"(?i)ignore\s+(all\s+)?(previous|prior)\s+instructions"),
    re.compile(r"(?i)you\s+are\s+now\s+(an?|the)?\s*"),
    re.compile(r"(?i)system\s+prompt"),
    re.compile(r"(?i)disregard\s+(the\s+)?above"),
    re.compile(r"(?i)<\|im_start\|>|<\|im_end\|>"),
]

class SecuritySanitizer:

    @classmethod
    def redact_secrets(cls, text: str) -> str:
        if not text:
            return ""
        result = text
        for pattern in SECRET_PATTERNS:
            result = pattern.sub("[REDACTED_SECRET]", result)
        return result

    @classmethod
    def sanitize_untrusted_input(cls, text: str) -> Tuple[str, bool]:
        if not text:
            return "", False

        injection_detected = False
        sanitized = cls.redact_secrets(text)

        for pattern in INJECTION_PATTERNS:
            if pattern.search(sanitized):
                injection_detected = True
                sanitized = pattern.sub("[POTENTIAL_INJECTION_DEFUSED]", sanitized)

        return sanitized, injection_detected

    @classmethod
    def wrap_untrusted_context(cls, tag: str, content: str) -> str:
        sanitized, _ = cls.sanitize_untrusted_input(content)
        return f"<{tag}>\n{sanitized}\n</{tag}>"


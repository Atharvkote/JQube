import hashlib
import re
from typing import Optional
from ..schemas.verification_feedback import (
    VerificationFeedback, FeedbackCategory, FailureClassification,
    VerificationStatus
)

class FailureClassifier:
    """
    Classifies external verification feedback, extracts affected symbols and files,
    and produces a deterministic failure fingerprint.
    """

    @classmethod
    def classify_failure(cls, feedback: VerificationFeedback) -> FailureClassification:
        cat = feedback.feedback_category
        fc = feedback.failure_context
        msg = fc.message if fc else feedback.summary
        comp_output = fc.compiler_output if fc else ""
        scanner_rule = fc.rule_id if fc else ""
        affected_file = fc.affected_file if (fc and fc.affected_file) else (
            feedback.affected_files[0] if feedback.affected_files else None
        )

        is_actionable = True
        requires_code_change = True
        affected_symbol: Optional[str] = None
        root_cause_summary = ""
        recommended_action = ""

        # Case 1: Verification Passed
        if cat == FeedbackCategory.VERIFICATION_PASSED or feedback.verification_status == VerificationStatus.PASSED:
            return FailureClassification(
                primary_category=FeedbackCategory.VERIFICATION_PASSED,
                is_actionable=False,
                requires_code_change=False,
                failure_fingerprint="passed",
                root_cause_summary="JQube independent verification succeeded.",
                affected_file=affected_file,
                affected_symbol=None,
                recommended_action="No correction required. Retain candidate patch."
            )

        # Case 2: Verification Incomplete / Infrastructure Timeout
        elif cat == FeedbackCategory.VERIFICATION_INCOMPLETE or "timeout" in msg.lower() or "unavailable" in msg.lower():
            return FailureClassification(
                primary_category=FeedbackCategory.VERIFICATION_INCOMPLETE,
                is_actionable=False,
                requires_code_change=False,
                failure_fingerprint="incomplete",
                root_cause_summary="Verification pipeline timed out or execution environment was incomplete.",
                affected_file=affected_file,
                affected_symbol=None,
                recommended_action="Wait for infrastructure recovery or rescan dispatch without modifying patch."
            )

        # Case 3: Policy Rejection
        elif cat == FeedbackCategory.POLICY_REJECTION:
            return FailureClassification(
                primary_category=FeedbackCategory.POLICY_REJECTION,
                is_actionable=True,
                requires_code_change=True,
                failure_fingerprint=cls._compute_fingerprint(cat.value, affected_file, msg),
                root_cause_summary=f"Patch rejected by JQube security policy: {msg}",
                affected_file=affected_file,
                affected_symbol=None,
                recommended_action="Adjust patch scope to conform with organizational policy."
            )

        # Case 4: Compilation Failure
        elif cat == FeedbackCategory.COMPILATION_FAILURE or cat == FeedbackCategory.BUILD_FAILURE:
            # Check for missing symbol or import
            sym_match = re.search(r'cannot find symbol\s+(?:symbol:\s+)?(?:variable|method|class)\s+([A-Za-z0-9_]+)', comp_output or msg)
            if sym_match:
                affected_symbol = sym_match.group(1)
            root_cause_summary = f"Compilation failure: {msg}"
            recommended_action = f"Add missing import or correct declaration for {affected_symbol or 'referenced symbols'}."

        # Case 5: Regression Test Failure
        elif cat == FeedbackCategory.REGRESSION_TEST_FAILURE:
            test_target = (fc.test_name if fc else None) or (fc.test_class if fc else None) or "regression test"
            affected_symbol = fc.test_name if fc else None
            root_cause_summary = f"Regression test '{test_target}' failed against remediated patch: {msg}"
            recommended_action = "Fix business logic implementation to fulfill test assertion without weakening the test."

        # Case 6: Security Rescan Finding Persists
        elif cat == FeedbackCategory.SECURITY_RESCAN_FINDING:
            rule = scanner_rule or (fc.cwe_id if fc else "security rule")
            root_cause_summary = f"Security rescan identified unresolved finding ({rule}): {msg}"
            recommended_action = "Deepen vulnerability remediation using strict query parameterization or input sanitization."

        # Case 7: Newly Introduced Secret Detection
        elif cat == FeedbackCategory.SECRET_DETECTION or "secret" in msg.lower() or "key" in msg.lower():
            root_cause_summary = "Hardcoded credential detected in newly proposed code."
            recommended_action = "Remove static credential literal and externalize to environment configuration."

        else:
            root_cause_summary = f"Verification failure: {msg}"
            recommended_action = "Investigate failure context and apply corrective code changes."

        fingerprint = cls._compute_fingerprint(cat.value, affected_file, msg)

        return FailureClassification(
            primary_category=cat,
            is_actionable=is_actionable,
            requires_code_change=requires_code_change,
            failure_fingerprint=fingerprint,
            root_cause_summary=root_cause_summary,
            affected_file=affected_file,
            affected_symbol=affected_symbol,
            recommended_action=recommended_action
        )

    @classmethod
    def _compute_fingerprint(cls, category: str, file_path: Optional[str], message: str) -> str:
        clean_msg = re.sub(r'\d+', '', message[:200]).strip().lower()
        key = f"{category}::{file_path or 'unknown'}::{clean_msg}"
        return hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]

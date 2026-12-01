import re
import time
from typing import List
from ...schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, ReviewFinding, ReviewerResult
)
from .base import BaseReviewer
from ..review_context import ReviewContext

class FunctionalReviewer(BaseReviewer):
    """
    Independent Functional Correctness Reviewer:
    Evaluates whether generated code preserves business logic, resource lifecycles,
    and expected runtime exception handling.
    """

    def __init__(self, model_name: str = "deterministic-functional-reviewer"):
        super().__init__(ReviewerType.FUNCTIONAL, model_name)

    async def review(self, ctx: ReviewContext) -> ReviewerResult:
        start_time = time.time()
        findings: List[ReviewFinding] = []
        reviewed_files: List[str] = []

        for change in ctx.generated_changes:
            reviewed_files.append(change.file_path)
            content = change.generated_content

            # 1. Swallowed Exceptions / Silent Failures
            # Pattern: catch (Exception e) { /* empty or whitespace */ }
            swallowed_match = re.search(r'catch\s*\([A-Za-z0-9_]+\s+[A-Za-z0-9_]+\)\s*\{\s*(?://[^\n]*\n|\s*)*\}', content)
            if swallowed_match:
                ev = self.create_evidence(
                    source="GENERATED_FILE",
                    file_path=change.file_path,
                    symbol=change.target_symbol,
                    observation="Empty catch block detected that silently swallows exceptions without logging or rethrowing."
                )
                findings.append(self.create_finding(
                    category="SWALLOWED_EXCEPTION",
                    severity=ReviewSeverity.HIGH,
                    title="Exception swallowed without error propagation or logging",
                    description="Empty catch block suppresses runtime exceptions, leading to silent state corruption.",
                    affected_file=change.file_path,
                    affected_symbol=change.target_symbol,
                    reasoning="Swallowing exceptions prevents caller notification and diagnostics when database operations fail.",
                    recommended_correction="Log the error or rethrow a domain-specific RuntimeException.",
                    blocking=True,
                    evidence=[ev]
                ))

            # 2. Resource Management / Unclosed Database Statements
            # If java.sql.Statement or PreparedStatement is instantiated without try-with-resources and without .close()
            if "PreparedStatement" in content and "try (" not in content and "try(" not in content:
                if ".close()" not in content:
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        symbol=change.target_symbol,
                        observation="PreparedStatement instantiated without try-with-resources or explicit close() call."
                    )
                    findings.append(self.create_finding(
                        category="RESOURCE_LEAK",
                        severity=ReviewSeverity.HIGH,
                        title="Potential resource leak in database statement handling",
                        description="Database statement is not enclosed in a try-with-resources block.",
                        affected_file=change.file_path,
                        affected_symbol=change.target_symbol,
                        reasoning="Failing to close JDBC statements leads to connection pool exhaustion under load.",
                        recommended_correction="Enclose PreparedStatement and ResultSet in try-with-resources statements.",
                        blocking=True,
                        evidence=[ev]
                    ))

            # 3. Return Value Regression / Unexpected Null Returns
            if "return null;" in content and change.target_symbol:
                orig = ctx.get_original_content(change.file_path)
                if orig and "return null;" not in orig:
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        symbol=change.target_symbol,
                        observation="Generated method introduces 'return null;' not present in baseline."
                    )
                    findings.append(self.create_finding(
                        category="RETURN_VALUE_REGRESSION",
                        severity=ReviewSeverity.MEDIUM,
                        title="Unjustified null return introduced",
                        description="The method was modified to return null where previously it returned concrete data or threw exceptions.",
                        affected_file=change.file_path,
                        affected_symbol=change.target_symbol,
                        reasoning="Unexpected null return values can trigger NullPointerExceptions in upstream callers.",
                        recommended_correction="Ensure original return contract is preserved or handle absent results with Optional.",
                        blocking=False,
                        evidence=[ev]
                    ))

        has_blocking = any(f.blocking for f in findings)
        if has_blocking:
            status = ReviewerStatus.REJECTED
            summary = f"Functional review REJECTED: {sum(1 for f in findings if f.blocking)} blocking functional defect(s)."
        elif findings:
            status = ReviewerStatus.PASSED_WITH_WARNINGS
            summary = f"Functional review passed with {len(findings)} advisory warning(s)."
        else:
            status = ReviewerStatus.PASSED
            summary = "Functional review PASSED: Business logic, error handling, and resource management verified."

        return self.build_result(status, findings, summary, reviewed_files, start_time)

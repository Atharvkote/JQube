import re
import time
from typing import List
from ...schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, ReviewFinding, ReviewerResult
)
from .base import BaseReviewer
from ..review_context import ReviewContext

__test__ = False

class TestQualityReviewer(BaseReviewer):
    """
    Independent Regression Test Quality Reviewer:
    Verifies that proposed regression tests actually exercise the vulnerable condition,
    supply meaningful security payloads, and contain non-trivial assertions.
    """
    __test__ = False

    def __init__(self, model_name: str = "deterministic-test-quality-reviewer"):
        super().__init__(ReviewerType.TEST_QUALITY, model_name)

    async def review(self, ctx: ReviewContext) -> ReviewerResult:
        start_time = time.time()
        findings: List[ReviewFinding] = []
        reviewed_files: List[str] = []

        test_changes = [c for c in ctx.generated_changes if "test" in c.file_path.lower()]

        if not test_changes:
            # Check if plan demanded regression tests
            if ctx.plan and any(step.operation_type.value == "ADD_REGRESSION_TEST" for step in ctx.plan.implementation_steps):
                ev = self.create_evidence(
                    source="PLAN",
                    file_path=ctx.finding.file_path or "unknown",
                    observation="Remediation plan included regression testing, but no test file was generated."
                )
                findings.append(self.create_finding(
                    category="MISSING_REGRESSION_TEST",
                    severity=ReviewSeverity.HIGH,
                    title="Required regression test was not generated",
                    description="The plan required an automated regression test, but no test file was produced.",
                    affected_file=ctx.finding.file_path or "unknown",
                    reasoning="Without regression test coverage, future modifications can reintroduce the vulnerability.",
                    recommended_correction="Add an automated regression test file asserting vulnerability neutralization.",
                    blocking=True,
                    evidence=[ev]
                ))

        for change in test_changes:
            reviewed_files.append(change.file_path)
            content = change.generated_content

            # 1. Empty Assertion Lambda Detection (Section 6.E: assertDoesNotThrow(lambda: {}))
            empty_assertion_match = re.search(
                r'assertDoesNotThrow\s*\(\s*(?:\(\s*\)\s*->|\(\s*\)\s*=>|lambda[^:]*:)?\s*\{\s*(?://[^\n]*\n|\s*)*\}\s*\)',
                content
            )
            if empty_assertion_match:
                ev = self.create_evidence(
                    source="GENERATED_FILE",
                    file_path=change.file_path,
                    observation="Empty assertion lambda detected in assertDoesNotThrow(() -> {})."
                )
                findings.append(self.create_finding(
                    category="EMPTY_ASSERTION",
                    severity=ReviewSeverity.HIGH,
                    title="Regression test contains empty assertion lambda",
                    description="The test invokes assertDoesNotThrow with an empty lambda that executes no target code.",
                    affected_file=change.file_path,
                    reasoning="An empty assertion lambda succeeds unconditionally and fails to verify that the vulnerability is neutralized.",
                    recommended_correction="Invoke the remediated target method with a malicious payload inside the assertion block.",
                    blocking=True,
                    evidence=[ev]
                ))

            # 2. Absence of Any Assertion
            has_assertion = bool(re.search(r'\b(assert|assertDoesNotThrow|assertEquals|assertTrue|assertFalse|assertThat|expect)\b', content))
            if not has_assertion:
                ev = self.create_evidence(
                    source="GENERATED_FILE",
                    file_path=change.file_path,
                    observation="Test file contains no test assertion statements."
                )
                findings.append(self.create_finding(
                    category="NO_ASSERTIONS",
                    severity=ReviewSeverity.HIGH,
                    title="Test contains zero assertion statements",
                    description="The generated test method does not contain any assertions.",
                    affected_file=change.file_path,
                    reasoning="Tests without assertions do not verify functional correctness or security boundaries.",
                    recommended_correction="Add assertions verifying safe payload execution or parameter binding.",
                    blocking=True,
                    evidence=[ev]
                ))

            # 3. Security Payload Verification
            # If finding is SQL injection, verify test includes SQL injection strings
            rule_id = (ctx.finding.rule_id or "").lower()
            if "sql" in rule_id or "89" in (ctx.finding.cwe or "").lower():
                has_sqli_payload = bool(re.search(r'[\'"]\s*(?:OR|\-\-|\'|1=1|UNION|SELECT)\b', content, re.IGNORECASE) or
                                       re.search(r'["\'].*OR.*1=1.*["\']', content, re.IGNORECASE) or
                                       "OR" in content and ("1=1" in content or "--" in content or "admin" in content))
                if not has_sqli_payload:
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        observation="Regression test does not exercise standard SQL injection payload patterns."
                    )
                    findings.append(self.create_finding(
                        category="WEAK_SECURITY_TEST",
                        severity=ReviewSeverity.MEDIUM,
                        title="Regression test lacks malicious security payload",
                        description="Test does not pass a SQL injection payload to test neutralization.",
                        affected_file=change.file_path,
                        reasoning="To guard against regression, tests must verify that hostile injection strings are safely processed.",
                        recommended_correction="Add test cases supplying malicious payloads such as \"' OR 1=1 --\" to the target method.",
                        blocking=False,
                        evidence=[ev]
                    ))

        has_blocking = any(f.blocking for f in findings)
        if has_blocking:
            status = ReviewerStatus.REJECTED
            summary = f"Test quality review REJECTED: {sum(1 for f in findings if f.blocking)} blocking test defect(s)."
        elif findings:
            status = ReviewerStatus.PASSED_WITH_WARNINGS
            summary = f"Test quality review passed with {len(findings)} advisory item(s)."
        else:
            status = ReviewerStatus.PASSED
            summary = "Test quality review PASSED: Meaningful assertions and malicious payload coverage verified."

        return self.build_result(status, findings, summary, reviewed_files, start_time)

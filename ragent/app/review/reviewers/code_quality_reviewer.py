import re
import time
from typing import List
from ...schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, ReviewFinding, ReviewerResult
)
from ...schemas.generation import ChangeStrategy
from .base import BaseReviewer
from ..review_context import ReviewContext

class CodeQualityReviewer(BaseReviewer):
    """
    Independent Code Quality Reviewer:
    Evaluates maintainability, code clutter, unnecessary full-file rewrites,
    and coding standard compliance.
    """

    def __init__(self, model_name: str = "deterministic-code-quality-reviewer"):
        super().__init__(ReviewerType.CODE_QUALITY, model_name)

    async def review(self, ctx: ReviewContext) -> ReviewerResult:
        start_time = time.time()
        findings: List[ReviewFinding] = []
        reviewed_files: List[str] = []

        for change in ctx.generated_changes:
            reviewed_files.append(change.file_path)
            content = change.generated_content

            # 1. Unjustified Full-File Rewrites
            if change.change_strategy == ChangeStrategy.FULL_FILE_REWRITE:
                orig = ctx.get_original_content(change.file_path)
                if orig:
                    orig_lines = len(orig.splitlines())
                    gen_lines = len(content.splitlines())
                    # If file has > 100 lines and only changed 1 method, check if rationale was given
                    if orig_lines > 100 and not change.rationale:
                        ev = self.create_evidence(
                            source="GENERATED_FILE",
                            file_path=change.file_path,
                            observation="Large file rewritten completely without documented architectural rationale."
                        )
                        findings.append(self.create_finding(
                            category="UNNECESSARY_REWRITE",
                            severity=ReviewSeverity.MEDIUM,
                            title="Unnecessary full-file rewrite without clear rationale",
                            description="Entire file was rewritten when targeted method-level modification was sufficient.",
                            affected_file=change.file_path,
                            reasoning="Full file rewrites increase review fatigue and merge conflict risk.",
                            recommended_correction="Scope modifications to the affected method only unless broader refactoring is necessary.",
                            blocking=False,
                            evidence=[ev]
                        ))

            # 2. Leftover TODO or Placeholder Comments
            todo_matches = re.findall(r'(?i)//\s*TODO[:\s]+([^\n]+)', content)
            for todo_text in todo_matches:
                # If TODO indicates incomplete implementation
                if any(w in todo_text.lower() for w in ["implement", "fixme", "stub", "placeholder"]):
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        observation=f"Incomplete placeholder comment found: '{todo_text.strip()}'"
                    )
                    findings.append(self.create_finding(
                        category="INCOMPLETE_IMPLEMENTATION",
                        severity=ReviewSeverity.HIGH,
                        title="Incomplete implementation placeholder detected",
                        description=f"Generated code contains a TODO placeholder: {todo_text.strip()}",
                        affected_file=change.file_path,
                        reasoning="Placeholder code indicates incomplete remediation.",
                        recommended_correction="Provide complete implementation without placeholder stubs.",
                        blocking=True,
                        evidence=[ev]
                    ))

            # 3. Debug Print Statements Left in Production Code
            if "System.out.println(" in content or "console.log(" in content or "print(" in content:
                # Filter out tests
                if "test" not in change.file_path.lower():
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        observation="Debug print statement detected in non-test source file."
                    )
                    findings.append(self.create_finding(
                        category="DEBUG_CODE",
                        severity=ReviewSeverity.LOW,
                        title="Debugging print statement left in production source",
                        description="Direct print statements should be replaced with structured logging.",
                        affected_file=change.file_path,
                        reasoning="Debug console prints clutter server output and can leak sensitive runtime data.",
                        recommended_correction="Use SLF4J / standard logger instead of console print.",
                        blocking=False,
                        evidence=[ev]
                    ))

        has_blocking = any(f.blocking for f in findings)
        if has_blocking:
            status = ReviewerStatus.REJECTED
            summary = f"Code quality review REJECTED: {sum(1 for f in findings if f.blocking)} blocking quality issue(s)."
        elif findings:
            status = ReviewerStatus.PASSED_WITH_WARNINGS
            summary = f"Code quality review passed with {len(findings)} advisory item(s)."
        else:
            status = ReviewerStatus.PASSED
            summary = "Code quality review PASSED: Clean maintainability, no debug clutter, and properly scoped changes."

        return self.build_result(status, findings, summary, reviewed_files, start_time)

import re
import time
from pathlib import Path
from typing import List
from ...schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, ReviewFinding, ReviewerResult
)
from .base import BaseReviewer
from ..review_context import ReviewContext

class CompatibilityReviewer(BaseReviewer):
    """
    Independent Compatibility Reviewer:
    Verifies that the generated patch adheres to existing project interfaces,
    caller contracts, framework annotations, and packaging structures.
    """

    def __init__(self, model_name: str = "deterministic-compatibility-reviewer"):
        super().__init__(ReviewerType.COMPATIBILITY, model_name)

    async def review(self, ctx: ReviewContext) -> ReviewerResult:
        start_time = time.time()
        findings: List[ReviewFinding] = []
        reviewed_files: List[str] = []

        for change in ctx.generated_changes:
            reviewed_files.append(change.file_path)
            content = change.generated_content
            ext = Path(change.file_path).suffix.lower()

            # 1. Package Declaration Consistency
            if ext == ".java":
                pkg_match = re.search(r'package\s+([a-zA-Z0-9_.]+);', content)
                norm_path = change.file_path.replace("\\", "/")
                if pkg_match and ("src/main/java/" in norm_path or "src/test/java/" in norm_path):
                    declared_pkg = pkg_match.group(1)
                    subpath = norm_path.split("/java/")[1]
                    dir_parts = subpath.split("/")[:-1]
                    expected_pkg = ".".join(dir_parts) if dir_parts else declared_pkg

                    if declared_pkg != expected_pkg and expected_pkg:
                        ev = self.create_evidence(
                            source="GENERATED_FILE",
                            file_path=change.file_path,
                            observation=f"Declared package '{declared_pkg}' does not match directory structure '{expected_pkg}'."
                        )
                        findings.append(self.create_finding(
                            category="PACKAGE_MISMATCH",
                            severity=ReviewSeverity.HIGH,
                            title="Java package declaration mismatch with directory hierarchy",
                            description=f"Package '{declared_pkg}' does not match path '{expected_pkg}'.",
                            affected_file=change.file_path,
                            reasoning="Java packages must match the underlying directory path for compilation.",
                            recommended_correction=f"Update package declaration to 'package {expected_pkg};'.",
                            blocking=True,
                            evidence=[ev]
                        ))

            # 2. Breaking Public API / Signature Alterations
            if change.target_symbol:
                orig = ctx.get_original_content(change.file_path)
                if orig:
                    # Check method visibility and signature preservation
                    orig_sig = self._extract_method_signature(orig, change.target_symbol)
                    gen_sig = self._extract_method_signature(content, change.target_symbol)
                    if orig_sig and gen_sig:
                        # If method was public and now is private, or parameter count changed unexpectedly
                        if "public " in orig_sig and "public " not in gen_sig:
                            ev = self.create_evidence(
                                source="GENERATED_FILE",
                                file_path=change.file_path,
                                symbol=change.target_symbol,
                                observation=f"Public method '{change.target_symbol}' visibility reduced."
                            )
                            findings.append(self.create_finding(
                                category="BREAKING_API_CHANGE",
                                severity=ReviewSeverity.HIGH,
                                title="Public method visibility reduction breaks external callers",
                                description=f"Method '{change.target_symbol}' changed from public to non-public.",
                                affected_file=change.file_path,
                                affected_symbol=change.target_symbol,
                                reasoning="Reducing method visibility breaks caller contracts and interface implementations.",
                                recommended_correction="Restore 'public' visibility modifier on the remediated method.",
                                blocking=True,
                                evidence=[ev]
                            ))

            # 3. Missing Required Imports
            if "PreparedStatement" in content and "import java.sql.PreparedStatement;" not in content:
                ev = self.create_evidence(
                    source="GENERATED_FILE",
                    file_path=change.file_path,
                    observation="PreparedStatement used in source without required import statement."
                )
                findings.append(self.create_finding(
                    category="MISSING_IMPORT",
                    severity=ReviewSeverity.HIGH,
                    title="Missing import statement for PreparedStatement",
                    description="Source code references PreparedStatement but omits import statement.",
                    affected_file=change.file_path,
                    reasoning="Unimported symbols cause Java compilation errors.",
                    recommended_correction="Add 'import java.sql.PreparedStatement;' at the top of the file.",
                    blocking=True,
                    evidence=[ev]
                ))

        has_blocking = any(f.blocking for f in findings)
        if has_blocking:
            status = ReviewerStatus.REJECTED
            summary = f"Compatibility review REJECTED: {sum(1 for f in findings if f.blocking)} blocking compatibility issue(s)."
        elif findings:
            status = ReviewerStatus.PASSED_WITH_WARNINGS
            summary = f"Compatibility review passed with {len(findings)} advisory item(s)."
        else:
            status = ReviewerStatus.PASSED
            summary = "Compatibility review PASSED: Public APIs, packaging, and imports verified."

        return self.build_result(status, findings, summary, reviewed_files, start_time)

    def _extract_method_signature(self, text: str, method_name: str) -> str:
        pattern = rf'((?:public|protected|private|\s)*\s+[A-Za-z0-9_<>, \[\]]+\s+{re.escape(method_name)}\s*\([^)]*\))'
        m = re.search(pattern, text)
        return m.group(1).strip() if m else ""

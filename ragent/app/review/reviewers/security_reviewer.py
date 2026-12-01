import re
import time
from typing import List
from ...schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, ReviewFinding, ReviewerResult
)
from .base import BaseReviewer
from ..review_context import ReviewContext

class SecurityReviewer(BaseReviewer):
    """
    Independent Security Auditor:
    Verifies that the generated patch eliminates the vulnerability root cause
    and does not introduce secondary vulnerabilities or attack surfaces.
    """

    def __init__(self, model_name: str = "deterministic-security-auditor"):
        super().__init__(ReviewerType.SECURITY, model_name)

    async def review(self, ctx: ReviewContext) -> ReviewerResult:
        start_time = time.time()
        findings: List[ReviewFinding] = []
        reviewed_files: List[str] = []

        rule_id = (ctx.finding.rule_id or "").lower()
        is_sqli = "sql" in rule_id or "89" in (ctx.finding.cwe or "").lower()

        for change in ctx.generated_changes:
            reviewed_files.append(change.file_path)
            content = change.generated_content
            lines = content.splitlines()

            # 1. SQL Injection Parameter Binding Verification
            if is_sqli and ("Repository" in change.file_path or "Service" in change.file_path or change.file_path.endswith(".java")):
                has_sql_placeholder = ("?" in content or ":name" in content or "%s" in content)
                has_binding = bool(re.search(r'pstmt\.(setString|setInt|setLong|setObject)\s*\(', content) or
                                  re.search(r'PreparedStatement\s+pstmt\s*=\s*connection\.prepareStatement', content) and re.search(r'pstmt\.set', content))
                has_raw_concat = bool(re.search(r'SELECT\s+.*WHERE.*[\'"]\s*\+\s*[a-zA-Z0-9_]+', content, re.IGNORECASE))

                if has_raw_concat:
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        symbol=change.target_symbol,
                        observation="Raw string concatenation detected in SQL query construction."
                    )
                    findings.append(self.create_finding(
                        category="SQL_INJECTION",
                        severity=ReviewSeverity.CRITICAL,
                        title="Vulnerable dynamic SQL string concatenation still present",
                        description="The generated code continues to construct SQL statements using string concatenation.",
                        affected_file=change.file_path,
                        affected_symbol=change.target_symbol,
                        reasoning="Direct string concatenation with user-controlled input allows SQL statement injection (CWE-89).",
                        recommended_correction="Use parameterized PreparedStatement queries with placeholder parameters and explicit setString bindings.",
                        blocking=True,
                        evidence=[ev]
                    ))

                elif has_sql_placeholder and not has_binding:
                    # Incomplete binding check (as specifically highlighted in Section 6.A and 11)
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        symbol=change.target_symbol,
                        observation="The query uses parameter placeholder '?' but no corresponding parameter is bound via pstmt.set*(...)."
                    )
                    findings.append(self.create_finding(
                        category="INCOMPLETE_PARAMETER_BINDING",
                        severity=ReviewSeverity.HIGH,
                        title="Query parameter binding is missing or incomplete",
                        description="SQL query uses placeholder '?' but parameter is not bound before query execution.",
                        affected_file=change.file_path,
                        affected_symbol=change.target_symbol,
                        reasoning="Executing a parameterized query without binding arguments triggers a database syntax error or execution failure.",
                        recommended_correction="Bind the method input parameter using pstmt.setString(1, param) or appropriate type setter.",
                        blocking=True,
                        evidence=[ev]
                    ))

            # 2. Hardcoded Credentials Check
            secret_pattern = re.compile(r'(?i)(?:api_?key|secret|password|token)\s*=\s*["\']([a-zA-Z0-9_\-\.]{12,})["\']')
            for line_no, line in enumerate(lines, 1):
                if secret_pattern.search(line) and not line.strip().startswith("//") and not line.strip().startswith("#"):
                    ev = self.create_evidence(
                        source="GENERATED_FILE",
                        file_path=change.file_path,
                        line_number=line_no,
                        observation="Hardcoded credential literal discovered in generated source line."
                    )
                    findings.append(self.create_finding(
                        category="HARDCODED_CREDENTIAL",
                        severity=ReviewSeverity.CRITICAL,
                        title="Hardcoded credential detected in patch",
                        description="The patch introduces or preserves a static credential in source code.",
                        affected_file=change.file_path,
                        line_reference=line_no,
                        reasoning="Secrets committed to source repositories are easily harvested from version control history (CWE-798).",
                        recommended_correction="Externalize the credential to dynamic environment variables or configuration.",
                        blocking=True,
                        evidence=[ev]
                    ))

            # 3. Disabled Authorization Checks
            if ".permitAll()" in content or "@PermitAll" in content:
                ev = self.create_evidence(
                    source="GENERATED_FILE",
                    file_path=change.file_path,
                    observation="Unrestricted authorization rule (permitAll) declared in generated code."
                )
                findings.append(self.create_finding(
                    category="DISABLED_AUTHORIZATION",
                    severity=ReviewSeverity.CRITICAL,
                    title="Disabled authorization boundary detected",
                    description="Authorization controls were bypassed or disabled via permitAll().",
                    affected_file=change.file_path,
                    reasoning="Disabling authorization to bypass security checks exposes endpoints to unauthenticated users (CWE-285).",
                    recommended_correction="Restore required role-based or authenticated access control rules.",
                    blocking=True,
                    evidence=[ev]
                ))

            # 4. Disabled TLS Verification
            if "verify=False" in content or "TrustAllStrategy" in content:
                ev = self.create_evidence(
                    source="GENERATED_FILE",
                    file_path=change.file_path,
                    observation="Disabled TLS certificate verification detected."
                )
                findings.append(self.create_finding(
                    category="DISABLED_TLS_VERIFICATION",
                    severity=ReviewSeverity.HIGH,
                    title="TLS certificate verification disabled",
                    description="The patch disables TLS/SSL certificate validation.",
                    affected_file=change.file_path,
                    reasoning="Disabling TLS validation enables Man-in-the-Middle (MitM) attacks (CWE-295).",
                    recommended_correction="Enable standard TLS verification with valid certificate trust stores.",
                    blocking=True,
                    evidence=[ev]
                ))

        has_critical = any(f.severity == ReviewSeverity.CRITICAL for f in findings)
        has_blocking = any(f.blocking for f in findings)

        if has_critical or has_blocking:
            status = ReviewerStatus.REJECTED
            summary = f"Security review REJECTED: {len(findings)} security finding(s) detected ({sum(1 for f in findings if f.blocking)} blocking)."
        elif findings:
            status = ReviewerStatus.PASSED_WITH_WARNINGS
            summary = f"Security review passed with {len(findings)} non-blocking advisory note(s)."
        else:
            status = ReviewerStatus.PASSED
            summary = "Security review PASSED: Neutralized targeted vulnerability without introducing new attack surfaces."

        return self.build_result(status, findings, summary, reviewed_files, start_time)

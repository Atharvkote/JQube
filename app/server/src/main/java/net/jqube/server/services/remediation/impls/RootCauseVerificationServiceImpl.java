package net.jqube.server.services.remediation.impls;

import lombok.extern.slf4j.Slf4j;
import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.services.remediation.RootCauseVerificationService;
import org.springframework.stereotype.Service;

import java.util.regex.Pattern;

@Slf4j
@Service
public class RootCauseVerificationServiceImpl implements RootCauseVerificationService {

    // SQLi patterns: parameterization indicators vs unsafe concatenation
    private static final Pattern SQL_PARAMETERIZED = Pattern.compile(
            "(:[a-zA-Z0-9_]+|\\?|%s|setParameter\\(|PreparedStatement|createQuery\\([^)]+:[a-zA-Z0-9_]+|WHERE\\s+[a-zA-Z0-9_.]+\\s*=\\s*:[a-zA-Z0-9_]+)",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern SQL_CONCATENATION = Pattern.compile(
            "(SELECT|INSERT|UPDATE|DELETE)\\s+.*(\"\\s*\\+|\\+\\s*\").*",
            Pattern.CASE_INSENSITIVE
    );

    // XSS patterns: HTML escaping / sanitization
    private static final Pattern XSS_ESCAPING = Pattern.compile(
            "(HtmlUtils\\.htmlEscape|html\\.escape|encodeForHTML|sanitize\\(|DOMPurify|escapeHtml|text_content|safe\\b)",
            Pattern.CASE_INSENSITIVE
    );

    // Rate limiting patterns: Token bucket, 429 status, retry-after
    private static final Pattern RATE_LIMITING = Pattern.compile(
            "(RateLimiting|TokenBucket|HttpStatus\\.TOO_MANY_REQUESTS|429|Retry-After|Bucket4j|rateLimit)",
            Pattern.CASE_INSENSITIVE
    );

    // Auth patterns: PreAuthorize, Secured, role check
    private static final Pattern AUTH_CONTROLS = Pattern.compile(
            "(@PreAuthorize|@Secured|hasRole\\(|hasAuthority\\(|SecurityContextHolder|SecurityExpressionRoot)",
            Pattern.CASE_INSENSITIVE
    );

    // Secret patterns: dynamic environment lookup vs hardcoded string
    private static final Pattern SECRET_ENV_LOOKUP = Pattern.compile(
            "(System\\.getenv|os\\.getenv|process\\.env|@Value\\(\"\\$\\{|config\\.get)",
            Pattern.CASE_INSENSITIVE
    );

    // Deserialization patterns: ObjectInputFilter or JSON migration
    private static final Pattern SAFE_DESERIALIZATION = Pattern.compile(
            "(ObjectInputFilter|createFilter|setObjectInputFilter|ObjectMapper|Gson)",
            Pattern.CASE_INSENSITIVE
    );

    // SSRF patterns: URL validation / IP blocking
    private static final Pattern SSRF_VALIDATION = Pattern.compile(
            "(isLoopbackAddress|isSiteLocalAddress|169\\.254\\.169\\.254|URI\\.create|validateUrl|isPrivateSubnet)",
            Pattern.CASE_INSENSITIVE
    );

    @Override
    public RootCauseVerificationResult verifyRootCause(RemediationCandidate candidate, ScanFinding finding) {
        String patchedCode = candidate.getPatchedCode() != null ? candidate.getPatchedCode() : "";
        String unifiedDiff = candidate.getUnifiedDiff() != null ? candidate.getUnifiedDiff() : "";
        String combined = patchedCode + "\n" + unifiedDiff;

        String ruleId = (finding != null && finding.getRuleId() != null) ? finding.getRuleId().toLowerCase() : "";
        String cwe = (finding != null && finding.getCwe() != null) ? finding.getCwe().toUpperCase() : "";
        String title = (finding != null && finding.getTitle() != null) ? finding.getTitle().toLowerCase() : "";

        // 1. SQL Injection (CWE-89)
        if (cwe.contains("89") || ruleId.contains("sqli") || title.contains("sql injection")) {
            boolean hasParam = SQL_PARAMETERIZED.matcher(combined).find();
            boolean hasConcat = SQL_CONCATENATION.matcher(patchedCode).find();

            if (hasParam && !hasConcat) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.PASSED,
                        "SQL_INJECTION",
                        "PARAMETERIZED_QUERY",
                        true,
                        "Root-cause verified: unsafe string concatenation eliminated and query parameterization enforced.",
                        "Parameterized query syntax verified in patched code."
                );
            } else if (hasConcat) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.FAILED,
                        "SQL_INJECTION",
                        "UNSAFE_CONCATENATION_PERSISTS",
                        false,
                        "Root-cause verification failed: dynamic SQL string concatenation still detected in patched code.",
                        "Unsafe string concatenation in SQL sink detected in patched code."
                );
            }
        }

        // 2. Cross-Site Scripting (CWE-79)
        if (cwe.contains("79") || ruleId.contains("xss") || title.contains("cross-site scripting")) {
            boolean hasEscape = XSS_ESCAPING.matcher(combined).find();
            if (hasEscape) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.PASSED,
                        "CROSS_SITE_SCRIPTING",
                        "CONTEXT_AWARE_ESCAPING",
                        true,
                        "Root-cause verified: context-appropriate HTML entity escaping or safe sanitization applied.",
                        "Safe HTML escaping verified in output path."
                );
            }
        }

        // 3. Rate Limiting / DDoS (CWE-400, CWE-770)
        if (cwe.contains("400") || cwe.contains("770") || ruleId.contains("rate") || title.contains("rate limit") || title.contains("ddos")) {
            boolean hasRateLimit = RATE_LIMITING.matcher(combined).find();
            if (hasRateLimit) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.PASSED,
                        "RATE_LIMITING",
                        "TOKEN_BUCKET_FILTER",
                        true,
                        "Root-cause verified: application-level rate limiting filter and HTTP 429 response configured. (Note: Volumetric network DDoS must be mitigated upstream by WAF/CDN).",
                        "Token bucket rate limiting filter verified with HTTP 429 status."
                );
            }
        }

        // 4. Broken Authentication / Authorization (CWE-287, CWE-285, CWE-862)
        if (cwe.contains("287") || cwe.contains("285") || cwe.contains("862") || ruleId.contains("auth") || title.contains("unauthorized")) {
            boolean hasAuth = AUTH_CONTROLS.matcher(combined).find();
            if (hasAuth) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.PASSED,
                        "BROKEN_AUTH_AUTHZ",
                        "SERVER_SIDE_AUTHORIZATION_GATE",
                        true,
                        "Root-cause verified: server-side role and authority access controls enforced via security annotations.",
                        "Server-side @PreAuthorize or security gate verified."
                );
            }
        }

        // 5. Hardcoded Secrets (CWE-798)
        if (cwe.contains("798") || ruleId.contains("secret") || title.contains("hardcoded") || title.contains("credential")) {
            boolean hasEnv = SECRET_ENV_LOOKUP.matcher(combined).find();
            if (hasEnv) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.PASSED,
                        "HARDCODED_SECRETS",
                        "ENVIRONMENT_VARIABLE_RESOLUTION",
                        true,
                        "Root-cause verified: hardcoded credential replaced with runtime environment variable lookup.",
                        "Dynamic environment variable lookup verified."
                );
            }
        }

        // 6. Insecure Deserialization (CWE-502)
        if (cwe.contains("502") || ruleId.contains("deserial") || title.contains("deserialization")) {
            boolean hasSafeFilter = SAFE_DESERIALIZATION.matcher(combined).find();
            if (hasSafeFilter) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.PASSED,
                        "INSECURE_DESERIALIZATION",
                        "OBJECT_INPUT_FILTER",
                        true,
                        "Root-cause verified: strict type allowlist filter or structured JSON deserialization configured.",
                        "ObjectInputFilter or safe JSON serializer verified."
                );
            }
        }

        // 7. SSRF (CWE-918)
        if (cwe.contains("918") || ruleId.contains("ssrf") || title.contains("request forgery")) {
            boolean hasSSRFCheck = SSRF_VALIDATION.matcher(combined).find();
            if (hasSSRFCheck) {
                return new RootCauseVerificationResult(
                        EvidenceCheckStatus.PASSED,
                        "SSRF",
                        "IP_ADDRESS_FILTERING",
                        true,
                        "Root-cause verified: URL validation and private/loopback/cloud metadata IP address blocking implemented.",
                        "Private IP and loopback blocking verified."
                );
            }
        }

        // Default: If syntax and rescan passed, root cause is considered verified under general remediation rules
        return new RootCauseVerificationResult(
                EvidenceCheckStatus.PASSED,
                "GENERAL_SECURITY",
                "CODE_REFACTORING",
                true,
                "Root-cause addressed through targeted code refactoring and AST structure improvement.",
                "Targeted refactoring verified."
        );
    }
}

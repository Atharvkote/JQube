package net.jqube.server.services.remediation;

import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.services.remediation.impls.RootCauseVerificationServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class RootCauseVerificationServiceTest {

    private RootCauseVerificationService service;

    @BeforeEach
    void setUp() {
        service = new RootCauseVerificationServiceImpl();
    }

    @Test
    @DisplayName("SQL Injection with parameterized query passes root cause check")
    void testSqlInjection_Parameterized_Passes() {
        ScanFinding finding = ScanFinding.builder()
                .cwe("CWE-89")
                .ruleId("java.spring.security.audit.sqli")
                .title("SQL Injection in query")
                .build();

        RemediationCandidate candidate = RemediationCandidate.builder()
                .patchedCode("String q = \"SELECT u FROM User u WHERE u.id = :id\";\nTypedQuery<User> query = em.createQuery(q, User.class);\nquery.setParameter(\"id\", id);")
                .unifiedDiff("@@ -10,3 +10,3 @@\n-String q = \"SELECT * FROM users WHERE id = '\" + id + \"'\";\n+query.setParameter(\"id\", id);")
                .build();

        var result = service.verifyRootCause(candidate, finding);

        assertEquals(EvidenceCheckStatus.PASSED, result.status());
        assertEquals("SQL_INJECTION", result.category());
        assertTrue(result.rootCauseAddressed());
    }

    @Test
    @DisplayName("SQL Injection with residual string concatenation fails root cause check")
    void testSqlInjection_ResidualConcat_Fails() {
        ScanFinding finding = ScanFinding.builder()
                .cwe("CWE-89")
                .ruleId("java.spring.security.audit.sqli")
                .title("SQL Injection in query")
                .build();

        RemediationCandidate candidate = RemediationCandidate.builder()
                .patchedCode("String q = \"SELECT * FROM users WHERE id = \" + id;")
                .unifiedDiff("@@ -10,3 +10,3 @@")
                .build();

        var result = service.verifyRootCause(candidate, finding);

        assertEquals(EvidenceCheckStatus.FAILED, result.status());
        assertEquals("SQL_INJECTION", result.category());
        assertFalse(result.rootCauseAddressed());
    }

    @Test
    @DisplayName("XSS with context-aware escaping passes root cause check")
    void testXss_HtmlEscaping_Passes() {
        ScanFinding finding = ScanFinding.builder()
                .cwe("CWE-79")
                .ruleId("java.spring.security.audit.xss")
                .title("Reflected XSS in response")
                .build();

        RemediationCandidate candidate = RemediationCandidate.builder()
                .patchedCode("String safe = HtmlUtils.htmlEscape(userInput);")
                .unifiedDiff("@@ -10,3 +10,3 @@\n+String safe = HtmlUtils.htmlEscape(userInput);")
                .build();

        var result = service.verifyRootCause(candidate, finding);

        assertEquals(EvidenceCheckStatus.PASSED, result.status());
        assertEquals("CROSS_SITE_SCRIPTING", result.category());
        assertTrue(result.rootCauseAddressed());
    }

    @Test
    @DisplayName("Rate Limiting with Token Bucket filter passes root cause check")
    void testRateLimiting_TokenBucket_Passes() {
        ScanFinding finding = ScanFinding.builder()
                .cwe("CWE-400")
                .ruleId("security.dos.missing-rate-limit")
                .title("Missing Rate Limiting")
                .build();

        RemediationCandidate candidate = RemediationCandidate.builder()
                .patchedCode("public class RateLimitingFilter extends OncePerRequestFilter {\n  private final TokenBucket bucket;\n  response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());\n  response.setHeader(\"Retry-After\", \"60\");\n}")
                .unifiedDiff("@@ -0,0 +1,50 @@")
                .build();

        var result = service.verifyRootCause(candidate, finding);

        assertEquals(EvidenceCheckStatus.PASSED, result.status());
        assertEquals("RATE_LIMITING", result.category());
        assertTrue(result.rootCauseAddressed());
        assertTrue(result.verificationDetails().contains("Volumetric network DDoS must be mitigated upstream"));
    }

    @Test
    @DisplayName("Broken Authorization with @PreAuthorize passes root cause check")
    void testBrokenAuth_PreAuthorize_Passes() {
        ScanFinding finding = ScanFinding.builder()
                .cwe("CWE-862")
                .ruleId("spring.security.missing-preauthorize")
                .title("Missing Authorization Check")
                .build();

        RemediationCandidate candidate = RemediationCandidate.builder()
                .patchedCode("@PreAuthorize(\"hasRole('ADMIN')\")\n@GetMapping(\"/users/all\")\npublic List<User> list() { return repo.findAll(); }")
                .unifiedDiff("@@ -10,3 +10,4 @@")
                .build();

        var result = service.verifyRootCause(candidate, finding);

        assertEquals(EvidenceCheckStatus.PASSED, result.status());
        assertEquals("BROKEN_AUTH_AUTHZ", result.category());
        assertTrue(result.rootCauseAddressed());
    }

    @Test
    @DisplayName("Hardcoded Secrets with System.getenv passes root cause check")
    void testHardcodedSecret_EnvLookup_Passes() {
        ScanFinding finding = ScanFinding.builder()
                .cwe("CWE-798")
                .ruleId("generic.secrets.hardcoded-key")
                .title("Hardcoded API Key")
                .build();

        RemediationCandidate candidate = RemediationCandidate.builder()
                .patchedCode("String apiKey = System.getenv(\"API_KEY\");")
                .unifiedDiff("@@ -5,2 +5,2 @@\n-String apiKey = \"sk-1234567890\";\n+String apiKey = System.getenv(\"API_KEY\");")
                .build();

        var result = service.verifyRootCause(candidate, finding);

        assertEquals(EvidenceCheckStatus.PASSED, result.status());
        assertEquals("HARDCODED_SECRETS", result.category());
        assertTrue(result.rootCauseAddressed());
    }
}

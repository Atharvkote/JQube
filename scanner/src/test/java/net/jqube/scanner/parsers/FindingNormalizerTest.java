package net.jqube.scanner.parsers;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.scanner.enums.FindingSeverity;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class FindingNormalizerTest {

    private FindingNormalizer normalizer;

    @BeforeEach
    void setUp() {
        normalizer = new FindingNormalizer(new ObjectMapper());
    }

    @Test
    void testNormalizeSeverity() {
        assertEquals(FindingSeverity.CRITICAL, normalizer.normalizeSeverity("CRITICAL"));
        assertEquals(FindingSeverity.HIGH, normalizer.normalizeSeverity("ERROR"));
        assertEquals(FindingSeverity.HIGH, normalizer.normalizeSeverity("HIGH"));
        assertEquals(FindingSeverity.MEDIUM, normalizer.normalizeSeverity("WARNING"));
        assertEquals(FindingSeverity.MEDIUM, normalizer.normalizeSeverity("WARN"));
        assertEquals(FindingSeverity.LOW, normalizer.normalizeSeverity("LOW"));
        assertEquals(FindingSeverity.INFO, normalizer.normalizeSeverity("INFO"));
        assertEquals(FindingSeverity.INFO, normalizer.normalizeSeverity("UNKNOWN"));
        assertEquals(FindingSeverity.INFO, normalizer.normalizeSeverity(null));
    }

    @Test
    void testNormalizeFilePath() {
        assertEquals("src/main/App.java", normalizer.normalizeFilePath("/src/src/main/App.java"));
        assertEquals("src/main/App.java", normalizer.normalizeFilePath("src/main/App.java"));
        assertEquals("src/main/App.java", normalizer.normalizeFilePath("./src/main/App.java"));
        assertEquals("src/main/App.java", normalizer.normalizeFilePath("/tmp/jqube/workspaces/sources/b82b5723-c836-492c-8c93-15dc98f21435/src/main/App.java"));
        assertEquals("pom.xml", normalizer.normalizeFilePath("/src/pom.xml"));
        assertEquals("pom.xml", normalizer.normalizeFilePath("/pom.xml"));
        assertEquals("pom.xml", normalizer.normalizeFilePath("/tmp/jqube/workspaces/sources/b82b5723-c836-492c-8c93-15dc98f21435/pom.xml"));
        assertEquals("App.java", normalizer.normalizeFilePath("App.java"));
    }

    @Test
    void testComputeFingerprintIsStable() {
        String fp1 = normalizer.computeFingerprint("SEMGREP", "rule-1", "src/App.java", 10, "CVE-2023-0001");
        String fp2 = normalizer.computeFingerprint("SEMGREP", "rule-1", "src/App.java", 10, "CVE-2023-0001");
        String fp3 = normalizer.computeFingerprint("semgrep", "rule-1", "/src/src/App.java", 10, "CVE-2023-0001");

        assertNotNull(fp1);
        assertEquals(64, fp1.length()); // SHA-256 hex length
        assertEquals(fp1, fp2);
        assertEquals(fp1, fp3);
    }

    @Test
    void testDeduplicateFindings() {
        NormalizedFinding f1 = NormalizedFinding.builder()
                .scanner("SEMGREP")
                .ruleId("rule-1")
                .filePath("src/App.java")
                .lineStart(10)
                .fingerprint("fp-123")
                .severity("HIGH")
                .build();

        NormalizedFinding f2 = NormalizedFinding.builder()
                .scanner("SEMGREP")
                .ruleId("rule-1")
                .filePath("src/App.java")
                .lineStart(10)
                .fingerprint("fp-123") // Duplicate fingerprint
                .severity("HIGH")
                .build();

        NormalizedFinding f3 = NormalizedFinding.builder()
                .scanner("SEMGREP")
                .ruleId("rule-2")
                .filePath("src/App.java")
                .lineStart(20)
                .fingerprint("fp-456")
                .severity("MEDIUM")
                .build();

        List<NormalizedFinding> result = normalizer.deduplicateFindings(List.of(f1, f2, f3));
        assertEquals(2, result.size());
        assertEquals("fp-123", result.get(0).fingerprint());
        assertEquals("fp-456", result.get(1).fingerprint());
    }

    @Test
    void testRedactSecret() {
        String sensitive = "Found key: AKIAIOSFODNN7EXAMPLE in properties";
        String redacted = normalizer.redactSecret(sensitive);
        assertFalse(redacted.contains("AKIAIOSFODNN7EXAMPLE"));
        assertTrue(redacted.contains("***REDACTED_SECRET***"));
    }
}

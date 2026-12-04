package net.jqube.scanner.parsers;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.scanner.enums.ToolExecutionStatus;
import net.jqube.scanner.models.report.ScanReport;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import net.jqube.scanner.models.report.ToolExecutionResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class ScanReportContractTest {

    private ScanResultAggregator aggregator;
    private ObjectMapper objectMapper;

    @TempDir
    Path tempDir;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());
        FindingNormalizer normalizer = new FindingNormalizer(objectMapper);
        aggregator = new ScanResultAggregator(objectMapper, normalizer);
    }

    @Test
    @DisplayName("Generates structured versioned ScanReport with schema 1.0.0, tool metadata, and valid checksum")
    void testVersionedReportGenerationAndIntegrity() throws IOException {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        Long repoId = 12345L;
        String repoUrl = "https://github.com/org/repo.git";
        String branch = "main";
        String commitSha = "0123456789abcdef0123456789abcdef01234567";

        NormalizedFinding f1 = NormalizedFinding.builder()
                .scanner("SEMGREP")
                .ruleId("java.lang.security.sqli")
                .title("SQL Injection")
                .description("Potential SQL injection detected")
                .severity("CRITICAL")
                .filePath("src/main/java/Service.java")
                .lineStart(42)
                .lineEnd(45)
                .cwe("CWE-89")
                .cve(null)
                .cvssScore(9.8)
                .remediation("Use parameterized queries")
                .fingerprint("fp-sqli-42")
                .metadataJson("{\"confidence\":\"HIGH\"}")
                .build();

        NormalizedFinding f2 = NormalizedFinding.builder()
                .scanner("GITLEAKS")
                .ruleId("aws-access-key")
                .title("Secret Detected: aws-access-key")
                .description("Hardcoded AWS key")
                .severity("HIGH")
                .filePath("config/application.yml")
                .lineStart(12)
                .lineEnd(12)
                .cwe("CWE-798")
                .cve(null)
                .remediation("Revoke and rotate the exposed secret immediately.")
                .fingerprint("fp-gitleaks-12")
                .metadataJson("{\"tag\":\"key\"}")
                .build();

        ToolExecutionResult res1 = ToolExecutionResult.builder()
                .toolName("SEMGREP")
                .status(ToolExecutionStatus.SUCCEEDED)
                .durationMs(1400)
                .exitCode(0)
                .findings(List.of(f1))
                .build();

        ToolExecutionResult res2 = ToolExecutionResult.builder()
                .toolName("GITLEAKS")
                .status(ToolExecutionStatus.SUCCEEDED)
                .durationMs(800)
                .exitCode(0)
                .findings(List.of(f2))
                .build();

        Instant started = Instant.now().minusSeconds(10);
        Instant completed = Instant.now();

        ScanReport report = aggregator.aggregateAndBuildReport(
                jobId, qubeId, repoId, repoUrl, branch, commitSha,
                started, completed, tempDir.toFile(),
                List.of(res1, res2), null, null
        );

        assertNotNull(report);
        assertEquals("1.0.0", report.schemaVersion());
        assertEquals(jobId, report.scanId());
        assertEquals(qubeId, report.qubeId());
        assertEquals(repoId, report.repositoryId());
        assertEquals(commitSha, report.commitSha());
        assertEquals("COMPLETED", report.status());
        assertNotNull(report.checksum());
        assertEquals(64, report.checksum().length());

        // Verify summary
        assertEquals(1, report.summary().critical());
        assertEquals(1, report.summary().high());
        assertEquals(2, report.summary().totalFindings());

        // Verify scanners
        assertEquals(2, report.scanners().size());

        // Verify findings details
        assertEquals(2, report.findings().size());
        ScanReport.NormalizedFinding finding1 = report.findings().stream()
                .filter(f -> "SEMGREP".equals(f.scanner()))
                .findFirst().orElseThrow();
        assertEquals("CWE-89", finding1.cwe());
        assertEquals(9.8, finding1.cvssScore());
        assertEquals("Use parameterized queries", finding1.remediation());

        // Verify report file was saved
        File summaryJson = new File(tempDir.toFile(), "summary.json");
        assertTrue(summaryJson.exists());

        // Verify serialized JSON can be deserialized back and recalculated checksum matches
        ScanReport deserialized = objectMapper.readValue(summaryJson, ScanReport.class);
        assertEquals(report.checksum(), deserialized.checksum());
        assertEquals(report.computeCalculatedChecksum(), deserialized.computeCalculatedChecksum());
    }
}

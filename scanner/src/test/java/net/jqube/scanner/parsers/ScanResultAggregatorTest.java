package net.jqube.scanner.parsers;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.scanner.enums.ScanStatus;
import net.jqube.scanner.enums.ToolExecutionStatus;
import net.jqube.scanner.models.report.ScanSummaryReport;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import net.jqube.scanner.models.report.ToolExecutionResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class ScanResultAggregatorTest {

    private ScanResultAggregator aggregator;
    private ObjectMapper objectMapper;

    @TempDir
    Path tempDir;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        FindingNormalizer normalizer = new FindingNormalizer(objectMapper);
        aggregator = new ScanResultAggregator(objectMapper, normalizer);
    }

    @Test
    void testAggregateAllSuccess() throws IOException {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        NormalizedFinding f1 = NormalizedFinding.builder()
                .scanner("SEMGREP")
                .ruleId("rule-1")
                .severity("CRITICAL")
                .fingerprint("fp-1")
                .build();

        NormalizedFinding f2 = NormalizedFinding.builder()
                .scanner("TRIVY")
                .ruleId("rule-2")
                .severity("HIGH")
                .fingerprint("fp-2")
                .build();

        ToolExecutionResult res1 = ToolExecutionResult.builder()
                .toolName("SEMGREP")
                .status(ToolExecutionStatus.SUCCEEDED)
                .durationMs(1500)
                .exitCode(0)
                .findings(List.of(f1))
                .build();

        ToolExecutionResult res2 = ToolExecutionResult.builder()
                .toolName("TRIVY")
                .status(ToolExecutionStatus.SUCCEEDED)
                .durationMs(2500)
                .exitCode(0)
                .findings(List.of(f2))
                .build();

        ScanSummaryReport report = aggregator.aggregateAndSave(jobId, qubeId, tempDir.toFile(), List.of(res1, res2));

        assertNotNull(report);
        assertEquals(ScanStatus.COMPLETED.name(), report.status());
        assertEquals(1, report.critical());
        assertEquals(1, report.high());
        assertEquals(2, report.totalFindings());
        assertEquals(2, report.toolRuns().size());

        File summaryJson = new File(tempDir.toFile(), "summary.json");
        assertTrue(summaryJson.exists());
    }

    @Test
    void testAggregatePartialSuccess() throws IOException {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        NormalizedFinding f1 = NormalizedFinding.builder()
                .scanner("SEMGREP")
                .ruleId("rule-1")
                .severity("MEDIUM")
                .fingerprint("fp-1")
                .build();

        ToolExecutionResult res1 = ToolExecutionResult.builder()
                .toolName("SEMGREP")
                .status(ToolExecutionStatus.SUCCEEDED)
                .durationMs(1200)
                .exitCode(0)
                .findings(List.of(f1))
                .build();

        ToolExecutionResult res2 = ToolExecutionResult.builder()
                .toolName("TRIVY")
                .status(ToolExecutionStatus.FAILED)
                .durationMs(500)
                .exitCode(1)
                .errorMessage("Docker timeout")
                .findings(List.of())
                .build();

        ScanSummaryReport report = aggregator.aggregateAndSave(jobId, qubeId, tempDir.toFile(), List.of(res1, res2));

        assertNotNull(report);
        assertEquals(ScanStatus.COMPLETED.name(), report.status());
        assertEquals(1, report.medium());
        assertEquals(1, report.totalFindings());
        assertEquals("FAILED", report.toolRuns().get(1).status());
    }

    @Test
    void testAggregateAllFailed() throws IOException {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ToolExecutionResult res1 = ToolExecutionResult.builder()
                .toolName("SEMGREP")
                .status(ToolExecutionStatus.FAILED)
                .durationMs(200)
                .exitCode(1)
                .errorMessage("Tool failed")
                .findings(List.of())
                .build();

        ScanSummaryReport report = aggregator.aggregateAndSave(jobId, qubeId, tempDir.toFile(), List.of(res1));

        assertNotNull(report);
        assertEquals(ScanStatus.FAILED.name(), report.status());
        assertEquals(0, report.totalFindings());
    }
}

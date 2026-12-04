package net.jqube.scanner.services;

import net.jqube.scanner.enums.ScanStatus;
import net.jqube.scanner.enums.ScanType;
import net.jqube.scanner.enums.ToolExecutionStatus;
import net.jqube.scanner.enums.TriggerType;
import net.jqube.scanner.models.messages.ScanRequestedMessage;
import net.jqube.scanner.models.report.ScanReport;
import net.jqube.scanner.models.report.ToolExecutionResult;
import net.jqube.scanner.parsers.ScanResultAggregator;
import net.jqube.scanner.publishers.ScanProgressPublisher;
import net.jqube.scanner.publishers.ScanResultPublisher;
import net.jqube.scanner.scanners.GitleaksScanner;
import net.jqube.scanner.scanners.SemgrepScanner;
import net.jqube.scanner.scanners.TrivyScanner;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;

import java.io.File;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class ScanOrchestratorIntegrationTest {

    private ScanOrchestrator orchestrator;

    private WorkspaceService workspaceService;
    private ScanLifecycleService lifecycleService;
    private ScanProgressPublisher progressPublisher;
    private ScanResultPublisher resultPublisher;
    private ScanResultAggregator resultAggregator;
    private SafeCleanupService cleanupService;
    private ServerIngestionClient serverIngestionClient;
    private ScannerHeartbeatService heartbeatService;
    private ScannerWorkerIdentity workerIdentity;
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    private SemgrepScanner semgrepScanner;
    private GitleaksScanner gitleaksScanner;
    private TrivyScanner trivyScanner;

    @TempDir
    Path tempDir;

    @BeforeEach
    void setUp() {
        workspaceService = mock(WorkspaceService.class);
        lifecycleService = mock(ScanLifecycleService.class);
        progressPublisher = mock(ScanProgressPublisher.class);
        resultPublisher = mock(ScanResultPublisher.class);
        resultAggregator = mock(ScanResultAggregator.class);
        cleanupService = mock(SafeCleanupService.class);
        serverIngestionClient = mock(ServerIngestionClient.class);
        heartbeatService = mock(ScannerHeartbeatService.class);
        workerIdentity = new ScannerWorkerIdentity("test-worker-1");
        objectMapper = new com.fasterxml.jackson.databind.ObjectMapper();
        objectMapper.registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());

        semgrepScanner = mock(SemgrepScanner.class);
        gitleaksScanner = mock(GitleaksScanner.class);
        trivyScanner = mock(TrivyScanner.class);

        orchestrator = new ScanOrchestrator(
                workspaceService, lifecycleService, progressPublisher,
                resultPublisher, resultAggregator, cleanupService,
                serverIngestionClient, heartbeatService, workerIdentity,
                objectMapper,
                semgrepScanner, gitleaksScanner, trivyScanner
        );

        when(lifecycleService.tryRegisterJob(any())).thenReturn(true);
    }

    @Test
    @DisplayName("Orchestrator updates lifecycle to RUNNING, executes scanners, sends report, and only then notifies completed")
    void testCompleteSuccessfulScanWorkflow() throws Exception {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanRequestedMessage message = new ScanRequestedMessage(
                UUID.randomUUID(), jobId, qubeId, 100L,
                "https://github.com/org/repo.git", "main", "abc1234",
                ScanType.SEMGREP, TriggerType.MANUAL, Instant.now()
        );

        File sourcesDir = tempDir.resolve("sources").toFile();
        File reportsDir = tempDir.resolve("reports").toFile();
        sourcesDir.mkdirs();
        reportsDir.mkdirs();

        WorkspaceContext context = WorkspaceContext.builder()
                .jobId(jobId)
                .qubeId(qubeId)
                .sourcesDir(sourcesDir)
                .reportsDir(reportsDir)
                .resolvedCommitSha("abc1234")
                .build();

        when(workspaceService.prepareWorkspace(eq(jobId), eq(qubeId), any(), any(), any())).thenReturn(context);

        ToolExecutionResult semgrepRes = ToolExecutionResult.builder()
                .toolName("SEMGREP")
                .status(ToolExecutionStatus.SUCCEEDED)
                .durationMs(500)
                .exitCode(0)
                .findings(List.of())
                .build();
        when(semgrepScanner.scan(any())).thenReturn(semgrepRes);

        ScanReport mockReport = ScanReport.builder()
                .schemaVersion("1.0.0")
                .scanId(jobId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("abc1234")
                .status("COMPLETED")
                .summary(new ScanReport.ScanSummary(0, 0, 0, 0, 0, 0))
                .scanners(List.of())
                .findings(List.of())
                .checksum("sha256-valid")
                .build();

        when(resultAggregator.aggregateAndBuildReport(
                eq(jobId), eq(qubeId), eq(100L), any(), any(), eq("abc1234"),
                any(), any(), eq(reportsDir), any(), any(), any()
        )).thenReturn(mockReport);

        orchestrator.orchestrate(message);

        // 1. Verify status updated to RUNNING
        verify(serverIngestionClient, times(1)).updateScanStatus(jobId, ScanStatus.RUNNING);

        // 2. Verify workspace prepared
        verify(workspaceService, times(1)).prepareWorkspace(jobId, qubeId, "https://github.com/org/repo.git", "main", "abc1234");

        // 3. Verify scanner ran
        verify(semgrepScanner, times(1)).scan(context);

        // 4. Verify report was sent via HTTP transport
        verify(serverIngestionClient, times(1)).sendReport(mockReport);

        // 5. Verify completion notification published
        verify(progressPublisher, times(1)).notifyScanCompleted(eq(qubeId), eq(jobId), eq(0), eq("COMPLETED"));

        // 6. Verify cleanup and unregister
        verify(cleanupService, times(1)).cleanupWorkspace(context);
        verify(lifecycleService, times(1)).unregisterJob(jobId);
    }

    @Test
    @DisplayName("When report transport fails, exception is rethrown, failure notified, and report artifacts preserved for retry")
    void testReportTransportFailureWorkflow() throws Exception {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanRequestedMessage message = new ScanRequestedMessage(
                UUID.randomUUID(), jobId, qubeId, 100L,
                "https://github.com/org/repo.git", "main", "abc1234",
                ScanType.SEMGREP, TriggerType.MANUAL, Instant.now()
        );

        File sourcesDir = tempDir.resolve("sources").toFile();
        File reportsDir = tempDir.resolve("reports").toFile();
        sourcesDir.mkdirs();
        reportsDir.mkdirs();
        new File(reportsDir, "summary.json").createNewFile();

        WorkspaceContext context = WorkspaceContext.builder()
                .jobId(jobId)
                .qubeId(qubeId)
                .sourcesDir(sourcesDir)
                .reportsDir(reportsDir)
                .resolvedCommitSha("abc1234")
                .build();

        when(workspaceService.prepareWorkspace(any(), any(), any(), any(), any())).thenReturn(context);
        when(semgrepScanner.scan(any())).thenReturn(ToolExecutionResult.builder()
                .toolName("SEMGREP")
                .status(ToolExecutionStatus.SUCCEEDED)
                .durationMs(100)
                .exitCode(0)
                .build());

        ScanReport mockReport = ScanReport.builder()
                .schemaVersion("1.0.0")
                .scanId(jobId)
                .qubeId(qubeId)
                .status("COMPLETED")
                .checksum("sha256-valid")
                .build();

        when(resultAggregator.aggregateAndBuildReport(any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(mockReport);

        // Simulate server rejecting report
        doThrow(new RuntimeException("Server connection refused")).when(serverIngestionClient).sendReport(mockReport);

        assertThrows(RuntimeException.class, () -> orchestrator.orchestrate(message));

        // Verify failure was notified
        verify(progressPublisher, times(1)).notifyScanFailed(eq(qubeId), eq(jobId), any());

        // Verify report artifacts preserved for retry without destroying workspace or overwriting summary
        verify(resultAggregator, times(1)).aggregateAndBuildReport(any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any());
        verify(serverIngestionClient, times(1)).sendReport(any());
        verify(cleanupService, never()).cleanupWorkspace(context);
        verify(heartbeatService, times(1)).stopHeartbeat(jobId);
        verify(lifecycleService, times(1)).unregisterJob(jobId);
    }
}

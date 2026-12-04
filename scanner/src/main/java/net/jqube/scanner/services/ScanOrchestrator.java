package net.jqube.scanner.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.enums.ScanStatus;
import net.jqube.scanner.enums.ScanType;
import net.jqube.scanner.models.messages.ScanRequestedMessage;
import net.jqube.scanner.models.report.ScanReport;
import net.jqube.scanner.models.report.ToolExecutionResult;
import net.jqube.scanner.parsers.ScanResultAggregator;
import net.jqube.scanner.publishers.ScanProgressPublisher;
import net.jqube.scanner.publishers.ScanResultPublisher;
import net.jqube.scanner.scanners.GitleaksScanner;
import net.jqube.scanner.scanners.SemgrepScanner;
import net.jqube.scanner.scanners.ToolScanner;
import net.jqube.scanner.scanners.TrivyScanner;
import org.springframework.stereotype.Service;

import java.io.File;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class ScanOrchestrator {

    private final WorkspaceService workspaceService;
    private final ScanLifecycleService lifecycleService;
    private final ScanProgressPublisher progressPublisher;
    private final ScanResultPublisher resultPublisher;
    private final ScanResultAggregator resultAggregator;
    private final SafeCleanupService cleanupService;
    private final ServerIngestionClient serverIngestionClient;
    private final ScannerHeartbeatService heartbeatService;
    private final ScannerWorkerIdentity workerIdentity;
    private final ObjectMapper objectMapper;

    private final SemgrepScanner semgrepScanner;
    private final GitleaksScanner gitleaksScanner;
    private final TrivyScanner trivyScanner;

    public void orchestrate(ScanRequestedMessage message) {
        orchestrate(message, 1);
    }

    public void orchestrate(ScanRequestedMessage message, Integer attempt) {
        if (message == null || message.jobId() == null) {
            log.warn("Discarding invalid or null scan request message");
            return;
        }

        if (!lifecycleService.tryRegisterJob(message.jobId())) {
            log.warn("JobId={} is already currently running locally. Discarding duplicate execution request.", message.jobId());
            return;
        }

        WorkspaceContext context = null;
        Instant scanStartedAt = Instant.now();
        boolean reportIngestedSuccessfully = false;
        ScanReport report = null;

        try {
            log.info("Starting scan orchestration: jobId={}, qubeId={}, scanType={}, commit={}, attempt={}, workerId={}",
                    message.jobId(), message.qubeId(), message.scanType(), message.commitSha(), attempt, workerIdentity.getWorkerId());

            // 1. Start background worker heartbeat
            heartbeatService.startHeartbeat(message.jobId(), workerIdentity.getWorkerId(), 20, 60);

            // 2. Notify accepted and update server lifecycle to RUNNING
            progressPublisher.notifyAccepted(message.qubeId(), message.jobId());
            serverIngestionClient.updateScanStatus(message.jobId(), ScanStatus.RUNNING);

            // 3. Prepare Workspace (Clone + Checkout Revision)
            context = workspaceService.prepareWorkspace(
                    message.jobId(),
                    message.qubeId(),
                    message.repositoryUrl(),
                    message.branch(),
                    message.commitSha()
            );

            progressPublisher.notifyWorkspaceReady(message.qubeId(), message.jobId(), context.getResolvedCommitSha());

            File summaryFile = new File(context.getReportsDir(), "summary.json");

            // 4. Check if an existing valid report can be reused (e.g. after delivery retry or interrupted ingestion)
            if (summaryFile.exists() && summaryFile.length() > 0) {
                try {
                    ScanReport cached = objectMapper.readValue(summaryFile, ScanReport.class);
                    if (cached != null && message.jobId().equals(cached.scanId()) && !"FAILED".equalsIgnoreCase(cached.status())) {
                        log.info("Reusing existing valid scan report for jobId={}. Skipping scanner tool execution.", message.jobId());
                        report = cached;
                    }
                } catch (Exception ex) {
                    log.debug("Existing summary file could not be parsed as ScanReport: {}", ex.getMessage());
                }
            }

            // 5. If no cached report, execute scanner tools
            if (report == null) {
                List<ToolScanner> scanners = selectScanners(message.scanType());
                List<ToolExecutionResult> toolResults = new ArrayList<>();
                for (ToolScanner scanner : scanners) {
                    ToolExecutionResult result = scanner.scan(context);
                    toolResults.add(result);
                }

                Instant scanCompletedAt = Instant.now();
                report = resultAggregator.aggregateAndBuildReport(
                        message.jobId(),
                        message.qubeId(),
                        message.repositoryId(),
                        message.repositoryUrl(),
                        message.branch(),
                        context.getResolvedCommitSha(),
                        scanStartedAt,
                        scanCompletedAt,
                        context.getReportsDir(),
                        toolResults,
                        null,
                        null
                );
            }

            // 6. Direct Authenticated HTTP Transport to Server
            serverIngestionClient.sendReport(report);
            reportIngestedSuccessfully = true;

            // 7. Publish progress and secondary queue completion notification
            int totalFindings = report.summary() != null ? report.summary().totalFindings() : 0;
            int critical = report.summary() != null ? report.summary().critical() : 0;
            int high = report.summary() != null ? report.summary().high() : 0;
            int medium = report.summary() != null ? report.summary().medium() : 0;
            int low = report.summary() != null ? report.summary().low() : 0;

            progressPublisher.notifyScanCompleted(message.qubeId(), message.jobId(), totalFindings, report.status());

            resultPublisher.publishScanCompleted(
                    message.jobId(),
                    message.qubeId(),
                    message.repositoryId(),
                    context.getResolvedCommitSha(),
                    report.status(),
                    critical,
                    high,
                    medium,
                    low,
                    summaryFile.getAbsolutePath(),
                    null
            );

            // 8. Safely cleanup workspace now that report was ingested
            cleanupService.cleanupWorkspace(context);

        } catch (Exception e) {
            log.error("Fatal error during scan orchestration for jobId={}: {}", message.jobId(), e.getMessage(), e);
            progressPublisher.notifyScanFailed(message.qubeId(), message.jobId(), e.getMessage());

            String commitSha = context != null ? context.getResolvedCommitSha() : message.commitSha();
            File reportsDir = context != null ? context.getReportsDir() : null;

            // Only build and deliver a failure report if the scan itself failed before producing a completed report;
            // otherwise preserve the completed summary.json on disk for retry without overwriting findings.
            if (report == null) {
                try {
                    ScanReport failedReport = resultAggregator.aggregateAndBuildReport(
                            message.jobId(),
                            message.qubeId(),
                            message.repositoryId(),
                            message.repositoryUrl(),
                            message.branch(),
                            commitSha,
                            scanStartedAt,
                            Instant.now(),
                            reportsDir,
                            List.of(),
                            ScanStatus.FAILED.name(),
                            e.getMessage()
                    );
                    serverIngestionClient.sendReport(failedReport);
                } catch (Exception sendEx) {
                    log.warn("Failed to deliver failure report to server for jobId={}: {}", message.jobId(), sendEx.getMessage());
                }
            } else {
                log.warn("Preserving completed scan report on disk for jobId={} after report delivery failure: {}",
                        message.jobId(), e.getMessage());
            }

            String resultLocation = context != null ? new File(context.getReportsDir(), "summary.json").getAbsolutePath() : null;
            resultPublisher.publishScanCompleted(
                    message.jobId(),
                    message.qubeId(),
                    message.repositoryId(),
                    commitSha,
                    ScanStatus.FAILED.name(),
                    0, 0, 0, 0,
                    resultLocation,
                    e.getMessage()
            );

            // If report was not ingested and workspace contains generated artifacts, preserve workspace for retry
            if (context != null && !reportIngestedSuccessfully && context.getReportsDir() != null && new File(context.getReportsDir(), "summary.json").exists()) {
                log.info("Preserving workspace and report artifacts for retry: jobId={}, path={}",
                        message.jobId(), context.getReportsDir());
            }

            throw new RuntimeException("Scan orchestration failed for jobId=" + message.jobId(), e);

        } finally {
            heartbeatService.stopHeartbeat(message.jobId());
            lifecycleService.unregisterJob(message.jobId());
        }
    }

    private List<ToolScanner> selectScanners(ScanType scanType) {
        ScanType type = scanType != null ? scanType : ScanType.ALL;
        return switch (type) {
            case SEMGREP -> List.of(semgrepScanner);
            case GIT_LEAKS -> List.of(gitleaksScanner);
            case TRIVY -> List.of(trivyScanner);
            case ALL -> List.of(semgrepScanner, gitleaksScanner, trivyScanner);
        };
    }
}

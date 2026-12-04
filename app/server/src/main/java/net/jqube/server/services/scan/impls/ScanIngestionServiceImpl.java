package net.jqube.server.services.scan.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.responses.ScanIngestionResponseDTO;
import net.jqube.server.dtos.scans.ScanReportDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.ToolExecutionStatus;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.exceptions.scans.ConflictingReportException;
import net.jqube.server.exceptions.scans.InvalidReportException;
import net.jqube.server.models.qube.QubeMetrics;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.models.scans.ScanToolRun;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.PostMergeVerificationService;
import net.jqube.server.services.scan.ReportChecksumUtil;
import net.jqube.server.services.scan.ScanIngestionService;
import net.jqube.server.services.scan.SseLogService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ScanIngestionServiceImpl implements ScanIngestionService {

    private final ScanJobRepository scanJobRepository;
    private final ScanToolRunRepository scanToolRunRepository;
    private final ScanFindingRepository scanFindingRepository;
    private final ScanLogRepository scanLogRepository;
    private final QubeMetricsRepository qubeMetricsRepository;
    private final SseLogService sseLogService;
    private final PostMergeVerificationService postMergeVerificationService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private net.jqube.server.services.pipeline.PipelineExecutionService pipelineExecutionService;

    private static final String SUPPORTED_SCHEMA_VERSION = "1.0.0";

    @Override
    @Transactional
    public void updateScanStatus(UUID scanId, ScanStatus status) {
        if (scanId == null || status == null) {
            throw new IllegalArgumentException("scanId and status must not be null");
        }

        ScanJob scanJob = scanJobRepository.findById(scanId)
                .orElseThrow(() -> new QubeNotFoundException("Scan job not found: " + scanId));

        // Only transition forward from QUEUED to RUNNING, avoiding overwriting terminal states
        if (scanJob.getStatus() == ScanStatus.QUEUED && status == ScanStatus.RUNNING) {
            scanJob.setStatus(ScanStatus.RUNNING);
            if (scanJob.getStartedAt() == null) {
                scanJob.setStartedAt(Instant.now());
            }
            scanJobRepository.save(scanJob);
            log.info("Scan job transitioned to RUNNING: scanId={}", scanId);
        } else {
            log.info("Scan job current state is {}, requested status {}. State unchanged.", scanJob.getStatus(), status);
        }
    }

    @Override
    @Transactional
    public ScanIngestionResponseDTO ingestReport(UUID scanId, ScanReportDTO report) {
        if (scanId == null || report == null) {
            throw new InvalidReportException("Scan ID and report payload must not be null");
        }

        log.info("Processing scan report ingestion: scanId={}, schemaVersion={}, reportStatus={}, checksum={}",
                scanId, report.schemaVersion(), report.status(), report.checksum());

        // 1. Validate ScanJob existence with pessimistic write lock to serialize concurrent report deliveries
        ScanJob scanJob = scanJobRepository.findByIdForUpdate(scanId)
                .orElseGet(() -> scanJobRepository.findById(scanId)
                        .orElseThrow(() -> new QubeNotFoundException("Scan job not found: " + scanId)));

        // 2. Validate ownership & consistency against persisted database records
        if (report.scanId() != null && !scanId.equals(report.scanId())) {
            throw new InvalidReportException("Path scanId (" + scanId + ") does not match report scanId (" + report.scanId() + ")");
        }

        if (report.qubeId() != null && !scanJob.getQubeId().equals(report.qubeId())) {
            throw new InvalidReportException("Qube ID mismatch. Expected: " + scanJob.getQubeId() + ", received: " + report.qubeId());
        }

        if (report.repositoryId() != null && !scanJob.getRepositoryId().equals(report.repositoryId())) {
            throw new InvalidReportException("Repository ID mismatch. Expected: " + scanJob.getRepositoryId() + ", received: " + report.repositoryId());
        }

        // 3. Validate commit SHA consistency
        String currentCommit = scanJob.getCommitSha();
        String reportCommit = report.commitSha();
        if (currentCommit != null && !currentCommit.isBlank() && !currentCommit.equalsIgnoreCase("HEAD")) {
            if (reportCommit != null && !reportCommit.isBlank() && !currentCommit.equalsIgnoreCase(reportCommit.trim())) {
                throw new InvalidReportException("Commit SHA mismatch. Expected: " + currentCommit + ", received: " + reportCommit);
            }
        } else if (reportCommit != null && !reportCommit.isBlank()) {
            // Scanner resolved HEAD commit to actual SHA
            scanJob.setCommitSha(reportCommit.trim());
        }

        // 4. Validate Schema Version
        if (!SUPPORTED_SCHEMA_VERSION.equals(report.schemaVersion())) {
            throw new InvalidReportException("Unsupported report schema version: " + report.schemaVersion() +
                    ". Expected: " + SUPPORTED_SCHEMA_VERSION);
        }

        // 5. Recalculate and validate checksum
        String recalculatedChecksum = report.computeCalculatedChecksum();
        if (report.checksum() == null || !ReportChecksumUtil.verifyChecksum(report.checksum(), recalculatedChecksum)) {
            log.error("Report checksum verification failed for scanId={}. Recalculated={}, Provided={}",
                    scanId, recalculatedChecksum, report.checksum());
            throw new InvalidReportException("Report checksum verification failed. Integrity validation rejected.");
        }

        // 6. Idempotency Check
        if (scanJob.getStatus() == ScanStatus.COMPLETED) {
            if (scanJob.getReportChecksum() != null && ReportChecksumUtil.verifyChecksum(report.checksum(), scanJob.getReportChecksum())) {
                log.info("Idempotent duplicate report delivery for scanId={}. Existing checksum matches.", scanId);
                return ScanIngestionResponseDTO.idempotentSuccess(scanId);
            } else {
                log.error("Conflicting duplicate report delivery for already completed scanId={}. Existing checksum={}, new checksum={}",
                        scanId, scanJob.getReportChecksum(), report.checksum());
                throw new ConflictingReportException("Conflicting report received for already completed scan: " + scanId);
            }
        }

        if (scanJob.getStatus() == ScanStatus.PROCESSING_RESULTS) {
            log.info("Report ingestion already in progress for scanId={}. Concurrent duplicate delivery deduplicated.", scanId);
            return ScanIngestionResponseDTO.idempotentSuccess(scanId);
        }

        if (scanJob.getStatus() == ScanStatus.FAILED) {
            if (scanJob.getReportChecksum() != null && ReportChecksumUtil.verifyChecksum(report.checksum(), scanJob.getReportChecksum())) {
                log.info("Idempotent duplicate failed report delivery for scanId={}.", scanId);
                return ScanIngestionResponseDTO.idempotentSuccess(scanId);
            } else {
                log.error("Conflicting duplicate report delivery for failed scanId={}.", scanId);
                throw new ConflictingReportException("Conflicting report received for failed scan: " + scanId);
            }
        }

        // 7. Lifecycle transition: PROCESSING_RESULTS
        scanJob.setStatus(ScanStatus.PROCESSING_RESULTS);
        scanJobRepository.save(scanJob);

        // 8. Persist Scanner Execution Metadata (Tool Runs)
        if (report.scanners() != null) {
            for (ScanReportDTO.ScannerExecutionDTO sc : report.scanners()) {
                ToolExecutionStatus toolStatus;
                try {
                    toolStatus = ToolExecutionStatus.valueOf(sc.status().toUpperCase());
                } catch (Exception e) {
                    toolStatus = ToolExecutionStatus.FAILED;
                }

                ScanToolRun toolRun = ScanToolRun.builder()
                        .scanJob(scanJob)
                        .toolName(sc.scanner() != null ? sc.scanner() : "UNKNOWN")
                        .status(toolStatus)
                        .startedAt(sc.startedAt())
                        .completedAt(sc.completedAt() != null ? sc.completedAt() : Instant.now())
                        .durationMs(sc.durationMs() != null ? sc.durationMs() : 0L)
                        .findingsCount(sc.findingsCount() != null ? sc.findingsCount() : 0)
                        .exitCode(sc.exitCode())
                        .errorMessage(sc.errorMessage())
                        .build();

                scanToolRunRepository.save(toolRun);

                // Persist scanner-wise logs in scan_logs (repo-wise and scanner-wise)
                try {
                    String scannerName = sc.scanner() != null ? sc.scanner().toUpperCase() : "SCANNER";
                    scanLogRepository.save(net.jqube.server.models.scans.ScanLog.builder()
                            .qubeId(scanJob.getQubeId())
                            .scanJobId(scanJob.getId())
                            .source(scannerName)
                            .logLevel(toolStatus == ToolExecutionStatus.FAILED ? "ERROR" : "INFO")
                            .eventType("TOOL_EXECUTION")
                            .message(String.format("[%s] Analysis finished with status %s in %d ms. Discovered %d finding(s). Exit code: %d%s",
                                    scannerName,
                                    toolStatus,
                                    sc.durationMs() != null ? sc.durationMs() : 0,
                                    sc.findingsCount() != null ? sc.findingsCount() : 0,
                                    sc.exitCode() != null ? sc.exitCode() : 0,
                                    sc.errorMessage() != null ? " - Details: " + sc.errorMessage() : ""))
                            .timestamp(sc.completedAt() != null ? sc.completedAt() : Instant.now())
                            .build());
                } catch (Exception ex) {
                    log.warn("Failed to persist scanner tool log: {}", ex.getMessage());
                }
            }
        }

        // 9. Persist Findings
        int persistedCount = 0;
        if (report.findings() != null) {
            java.util.Set<String> processedFingerprints = new java.util.HashSet<>();
            for (ScanReportDTO.FindingDTO f : report.findings()) {
                if (f.fingerprint() == null || f.fingerprint().isBlank()) {
                    continue;
                }

                // Deduplicate within this incoming report batch
                if (!processedFingerprints.add(f.fingerprint())) {
                    continue;
                }

                // Deduplicate by fingerprint within this scan job
                if (scanFindingRepository.existsByScanJobIdAndFingerprint(scanJob.getId(), f.fingerprint())) {
                    continue;
                }

                FindingSeverity severity;
                try {
                    severity = FindingSeverity.valueOf(f.severity() != null ? f.severity().toUpperCase() : "MEDIUM");
                } catch (Exception e) {
                    severity = FindingSeverity.MEDIUM;
                }

                ScanFinding finding = ScanFinding.builder()
                        .scanJob(scanJob)
                        .qubeId(scanJob.getQubeId())
                        .toolName(f.scanner() != null ? f.scanner() : "SCANNER")
                        .ruleId(f.ruleId() != null ? f.ruleId() : "unknown-rule")
                        .title(f.title() != null ? f.title() : "Security Finding")
                        .description(f.description())
                        .severity(severity)
                        .filePath(f.filePath())
                        .lineStart(f.lineStart())
                        .lineEnd(f.lineEnd())
                        .cve(f.cve())
                        .cwe(f.cwe())
                        .cvssScore(f.cvssScore())
                        .remediation(f.remediation())
                        .packageName(f.packageName())
                        .installedVersion(f.installedVersion())
                        .fixedVersion(f.fixedVersion())
                        .fingerprint(f.fingerprint())
                        .metadataJson(f.metadataJson())
                        .status(FindingStatus.OPEN)
                        .build();

                scanFindingRepository.save(finding);
                persistedCount++;
            }
        }

        // Persist Correlation stage log in scan_logs (repo-wise and stage-wise)
        try {
            scanLogRepository.save(net.jqube.server.models.scans.ScanLog.builder()
                    .qubeId(scanJob.getQubeId())
                    .scanJobId(scanJob.getId())
                    .source("CORRELATION")
                    .logLevel("INFO")
                    .eventType("SARIF_CORRELATION")
                    .message(String.format("[SARIF CORRELATION] Correlated and deduplicated findings across %d scanner engine(s). Total %d finding(s) indexed for repository.",
                            report.scanners() != null ? report.scanners().size() : 0, persistedCount))
                    .timestamp(Instant.now())
                    .build());
        } catch (Exception ex) {
            log.warn("Failed to persist correlation log: {}", ex.getMessage());
        }

        // 10. Update ScanJob completion metadata
        boolean isReportFailed = "FAILED".equalsIgnoreCase(report.status());
        scanJob.setStatus(isReportFailed ? ScanStatus.FAILED : ScanStatus.COMPLETED);
        scanJob.setCompletedAt(report.scanCompletedAt() != null ? report.scanCompletedAt() : Instant.now());
        scanJob.setReportChecksum(report.checksum());
        scanJob.setSchemaVersion(report.schemaVersion());
        scanJob.setErrorMessage(report.errorMessage());
        scanJob.setResultLocation("internal://api/v1/internal/scans/" + scanId + "/report");
        scanJob.setWorkerId(null);
        scanJob.setLeaseExpiresAt(null);

        if (report.summary() != null) {
            scanJob.setCriticalCount(report.summary().critical());
            scanJob.setHighCount(report.summary().high());
            scanJob.setMediumCount(report.summary().medium());
            scanJob.setLowCount(report.summary().low());
            scanJob.setTotalFindings(report.summary().totalFindings());
        } else {
            scanJob.setTotalFindings(persistedCount);
        }

        scanJobRepository.save(scanJob);

        // 11. Update Qube Metrics
        try {
            updateQubeMetrics(scanJob.getQubeId(), scanJob);
        } catch (Exception e) {
            log.error("Failed to update Qube metrics for qubeId={}: {}", scanJob.getQubeId(), e.getMessage());
        }

        // 12. SSE Completion Notification
        try {
            sseLogService.complete(scanJob.getQubeId());
        } catch (Exception e) {
            log.warn("Failed to notify SSE complete: {}", e.getMessage());
        }

        // 13. Evaluate Post-Merge Verification if applicable
        try {
            postMergeVerificationService.evaluatePostMergeScan(scanJob);
        } catch (Exception e) {
            log.error("Failed to evaluate post-merge verification for scanId={}: {}", scanId, e.getMessage(), e);
        }

        // 14. Trigger Automated Pipeline Remediation & Evidence Gate asynchronously AFTER commit
        // so report ingestion returns 201 immediately without holding the scan_jobs row lock during R-Agent/sandbox execution.
        if (pipelineExecutionService != null) {
            final UUID finalScanJobId = scanJob.getId();
            final String finalStatusName = scanJob.getStatus().name();
            final int finalCritical = scanJob.getCriticalCount();
            final int finalHigh = scanJob.getHighCount();
            final int finalMedium = scanJob.getMediumCount();
            final int finalLow = scanJob.getLowCount();

            Runnable dispatchFinalize = () -> java.util.concurrent.CompletableFuture.runAsync(() -> {
                try {
                    pipelineExecutionService.finalizeExecutionForScanJob(
                            finalScanJobId, finalStatusName, finalCritical, finalHigh, finalMedium, finalLow
                    );
                } catch (Exception e) {
                    log.warn("Failed to finalize automated pipeline execution for scanId={}: {}", finalScanJobId, e.getMessage());
                }
            });

            if (org.springframework.transaction.support.TransactionSynchronizationManager.isSynchronizationActive()) {
                org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                        new org.springframework.transaction.support.TransactionSynchronization() {
                            @Override
                            public void afterCommit() {
                                dispatchFinalize.run();
                            }
                        }
                );
            } else {
                dispatchFinalize.run();
            }
        }

        log.info("Scan report ingestion completed successfully: scanId={}, status={}, persistedFindings={}, totalFindings={}",
                scanId, scanJob.getStatus(), persistedCount, scanJob.getTotalFindings());

        return ScanIngestionResponseDTO.success(scanId, persistedCount);
    }

    private void updateQubeMetrics(UUID qubeId, ScanJob scanJob) {
        if (qubeId == null) return;
        qubeMetricsRepository.findByQubeId(qubeId).ifPresent(metrics -> {
            if (scanJob.getStatus() == ScanStatus.COMPLETED) {
                metrics.setSuccessfulScans(metrics.getSuccessfulScans() + 1);
            } else if (scanJob.getStatus() == ScanStatus.FAILED) {
                metrics.setFailedScans(metrics.getFailedScans() + 1);
            }

            metrics.setTotalFindings((long) scanJob.getTotalFindings());
            metrics.setCriticalFindings((long) scanJob.getCriticalCount());
            metrics.setHighFindings((long) scanJob.getHighCount());
            metrics.setMediumFindings((long) scanJob.getMediumCount());
            metrics.setLowFindings((long) scanJob.getLowCount());
            metrics.setOpenFindings((long) scanJob.getTotalFindings());

            qubeMetricsRepository.save(metrics);
        });
    }
}

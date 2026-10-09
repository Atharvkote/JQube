package net.jqube.server.queues.impls.rabbitmq.consumer;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.scans.ScanSummaryReportDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.ToolExecutionStatus;
import net.jqube.server.models.qube.QubeMetrics;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.models.scans.ScanToolRun;
import net.jqube.server.queues.consumers.ScanJobConsumer;
import net.jqube.server.queues.message.ScanCompletedMessage;
import net.jqube.server.repositories.*;
import net.jqube.server.services.scan.SseLogService;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.File;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class RMQScanJobConsumer implements ScanJobConsumer {

    private final ScanJobRepository scanJobRepository;
    private final ScanToolRunRepository scanToolRunRepository;
    private final ScanFindingRepository scanFindingRepository;
    private final QubeMetricsRepository qubeMetricsRepository;
    private final SseLogService sseLogService;
    private final ObjectMapper objectMapper;

    @Override
    @RabbitListener(
            queues = "jqube.scan.results",
            ackMode = "AUTO"
    )
    @Transactional
    public void handleScanCompleted(ScanCompletedMessage message) {
        if (message == null || message.jobId() == null) {
            log.warn("Received null or invalid ScanCompletedMessage");
            return;
        }

        log.info("Received scan completed message: jobId={}, status={}", message.jobId(), message.status());

        Optional<ScanJob> scanJobOpt = scanJobRepository.findById(message.jobId());
        if (scanJobOpt.isEmpty()) {
            log.error("Scan job not found for jobId={}. Discarding completion message.", message.jobId());
            return;
        }

        ScanJob scanJob = scanJobOpt.get();

        // Idempotency check: ignore duplicate completions
        if (scanJob.getStatus() == ScanStatus.COMPLETED || scanJob.getStatus() == ScanStatus.FAILED) {
            log.warn("Scan job jobId={} already in terminal state {}. Ignoring duplicate completion message.",
                    message.jobId(), scanJob.getStatus());
            return;
        }

        ScanStatus newStatus;
        try {
            newStatus = ScanStatus.valueOf(message.status());
        } catch (Exception e) {
            newStatus = ScanStatus.FAILED;
        }

        scanJob.setStatus(newStatus);
        scanJob.setCompletedAt(message.completedAt() != null ? message.completedAt() : Instant.now());
        if (message.commitSha() != null && !message.commitSha().isBlank() && !message.commitSha().startsWith("000000")) {
            scanJob.setCommitSha(message.commitSha());
        }
        scanJob.setErrorMessage(message.errorMessage());
        scanJob.setCriticalCount(message.critical());
        scanJob.setHighCount(message.high());
        scanJob.setMediumCount(message.medium());
        scanJob.setLowCount(message.low());
        scanJob.setTotalFindings(message.critical() + message.high() + message.medium() + message.low());
        scanJob.setResultLocation(message.resultLocation());

        scanJobRepository.save(scanJob);

        // Process report file if available on disk
        if (message.resultLocation() != null) {
            try {
                File reportFile = new File(message.resultLocation());
                if (reportFile.exists() && reportFile.isFile()) {
                    ScanSummaryReportDTO summary = objectMapper.readValue(reportFile, ScanSummaryReportDTO.class);
                    persistToolRunsAndFindings(scanJob, summary);
                } else {
                    log.info("Report file not found locally at {}. Skipping local finding ingestion.", message.resultLocation());
                }
            } catch (Exception e) {
                log.error("Failed to parse and persist scan report summary for jobId={}: {}", message.jobId(), e.getMessage(), e);
            }
        }

        // Update Qube metrics if present
        try {
            updateQubeMetrics(message.qubeId(), scanJob);
        } catch (Exception e) {
            log.error("Failed to update Qube metrics for qubeId={}: {}", message.qubeId(), e.getMessage());
        }

        // Notify and complete SSE stream
        if (message.qubeId() != null) {
            sseLogService.complete(message.qubeId());
        }

        log.info("Scan job successfully finalized: jobId={}, status={}, critical={}, high={}, medium={}, low={}",
                message.jobId(), scanJob.getStatus(), scanJob.getCriticalCount(), scanJob.getHighCount(),
                scanJob.getMediumCount(), scanJob.getLowCount());
    }

    private void persistToolRunsAndFindings(ScanJob scanJob, ScanSummaryReportDTO summary) {
        if (summary.toolRuns() != null) {
            for (ScanSummaryReportDTO.ToolRunDTO tr : summary.toolRuns()) {
                ToolExecutionStatus toolStatus;
                try {
                    toolStatus = ToolExecutionStatus.valueOf(tr.status());
                } catch (Exception e) {
                    toolStatus = ToolExecutionStatus.FAILED;
                }

                ScanToolRun toolRun = ScanToolRun.builder()
                        .scanJob(scanJob)
                        .toolName(tr.toolName())
                        .status(toolStatus)
                        .durationMs(tr.durationMs() != null ? tr.durationMs() : 0L)
                        .findingsCount(tr.findingsCount() != null ? tr.findingsCount() : 0)
                        .exitCode(tr.exitCode())
                        .errorMessage(tr.errorMessage())
                        .completedAt(Instant.now())
                        .build();

                scanToolRunRepository.save(toolRun);
            }
        }

        if (summary.findings() != null) {
            for (ScanSummaryReportDTO.FindingDTO f : summary.findings()) {
                // Deduplicate by fingerprint for this job
                if (scanFindingRepository.existsByScanJobIdAndFingerprint(scanJob.getId(), f.fingerprint())) {
                    continue;
                }

                FindingSeverity severity;
                try {
                    severity = FindingSeverity.valueOf(f.severity().toUpperCase());
                } catch (Exception e) {
                    severity = FindingSeverity.MEDIUM;
                }

                ScanFinding finding = ScanFinding.builder()
                        .scanJob(scanJob)
                        .qubeId(scanJob.getQubeId())
                        .toolName(f.scanner())
                        .ruleId(f.ruleId() != null ? f.ruleId() : "unknown-rule")
                        .title(f.title() != null ? f.title() : "Security Finding")
                        .description(f.description())
                        .severity(severity)
                        .filePath(f.filePath())
                        .lineStart(f.lineStart())
                        .lineEnd(f.lineEnd())
                        .cve(f.cve())
                        .packageName(f.packageName())
                        .installedVersion(f.installedVersion())
                        .fixedVersion(f.fixedVersion())
                        .fingerprint(f.fingerprint())
                        .metadataJson(f.metadataJson())
                        .status(FindingStatus.OPEN)
                        .build();

                scanFindingRepository.save(finding);
            }
        }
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

package net.jqube.scanner.parsers;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.enums.FindingSeverity;
import net.jqube.scanner.enums.ScanStatus;
import net.jqube.scanner.enums.ToolExecutionStatus;
import net.jqube.scanner.models.report.ScanReport;
import net.jqube.scanner.models.report.ScanSummaryReport;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import net.jqube.scanner.models.report.ScanSummaryReport.ToolRunReport;
import net.jqube.scanner.models.report.ToolExecutionResult;
import org.springframework.stereotype.Component;

import java.io.File;
import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class ScanResultAggregator {

    private final ObjectMapper objectMapper;
    private final FindingNormalizer normalizer;

    public ScanReport aggregateAndBuildReport(
            UUID jobId,
            UUID qubeId,
            Long repositoryId,
            String repositoryUrl,
            String branch,
            String commitSha,
            Instant scanStartedAt,
            Instant scanCompletedAt,
            File reportsDir,
            List<ToolExecutionResult> toolResults,
            String forcedStatus,
            String errorMessage
    ) throws IOException {

        List<ScanReport.ScannerExecution> scannerExecutions = new ArrayList<>();
        List<NormalizedFinding> allRawFindings = new ArrayList<>();

        int succeededCount = 0;
        int failedCount = 0;

        for (ToolExecutionResult tr : toolResults) {
            if (tr.getStatus() == ToolExecutionStatus.SUCCEEDED) {
                succeededCount++;
                if (tr.getFindings() != null) {
                    allRawFindings.addAll(tr.getFindings());
                }
            } else {
                failedCount++;
            }

            scannerExecutions.add(ScanReport.ScannerExecution.builder()
                    .scanner(tr.getToolName())
                    .version(null)
                    .status(tr.getStatus().name())
                    .startedAt(scanStartedAt)
                    .completedAt(scanCompletedAt)
                    .durationMs(tr.getDurationMs())
                    .findingsCount(tr.getFindings() != null ? tr.getFindings().size() : 0)
                    .exitCode(tr.getExitCode())
                    .errorMessage(tr.getErrorMessage())
                    .build());
        }

        List<NormalizedFinding> deduplicated = normalizer.deduplicateFindings(allRawFindings);

        int critical = 0;
        int high = 0;
        int medium = 0;
        int low = 0;
        int info = 0;

        List<ScanReport.NormalizedFinding> reportFindings = new ArrayList<>();
        for (NormalizedFinding f : deduplicated) {
            FindingSeverity sev = normalizer.normalizeSeverity(f.severity());
            switch (sev) {
                case CRITICAL -> critical++;
                case HIGH -> high++;
                case MEDIUM -> medium++;
                case LOW -> low++;
                case INFO -> info++;
            }

            reportFindings.add(ScanReport.NormalizedFinding.builder()
                    .fingerprint(f.fingerprint())
                    .scanner(f.scanner())
                    .ruleId(f.ruleId())
                    .title(f.title())
                    .description(f.description())
                    .severity(sev.name())
                    .filePath(f.filePath())
                    .lineStart(f.lineStart())
                    .lineEnd(f.lineEnd())
                    .cwe(f.cwe())
                    .cve(f.cve())
                    .cvssScore(f.cvssScore())
                    .remediation(f.remediation())
                    .packageName(f.packageName())
                    .installedVersion(f.installedVersion())
                    .fixedVersion(f.fixedVersion())
                    .metadataJson(f.metadataJson())
                    .build());
        }

        int totalFindings = reportFindings.size();

        String statusStr;
        if (forcedStatus != null) {
            statusStr = forcedStatus;
        } else if (toolResults.isEmpty() || failedCount == toolResults.size()) {
            statusStr = ScanStatus.FAILED.name();
        } else {
            statusStr = ScanStatus.COMPLETED.name();
        }

        ScanReport.ScanSummary summary = ScanReport.ScanSummary.builder()
                .critical(critical)
                .high(high)
                .medium(medium)
                .low(low)
                .info(info)
                .totalFindings(totalFindings)
                .build();

        ScanReport report = ScanReport.builder()
                .schemaVersion("1.0.0")
                .scanId(jobId)
                .qubeId(qubeId)
                .repositoryId(repositoryId)
                .repositoryUrl(repositoryUrl)
                .branch(branch)
                .commitSha(commitSha)
                .scanStartedAt(scanStartedAt)
                .scanCompletedAt(scanCompletedAt)
                .status(statusStr)
                .errorMessage(errorMessage)
                .summary(summary)
                .scanners(scannerExecutions)
                .findings(reportFindings)
                .build();

        // Compute deterministic checksum
        String checksum = report.computeCalculatedChecksum();

        // Create finalized report with checksum
        ScanReport finalizedReport = ScanReport.builder()
                .schemaVersion(report.schemaVersion())
                .scanId(report.scanId())
                .qubeId(report.qubeId())
                .repositoryId(report.repositoryId())
                .repositoryUrl(report.repositoryUrl())
                .branch(report.branch())
                .commitSha(report.commitSha())
                .scanStartedAt(report.scanStartedAt())
                .scanCompletedAt(report.scanCompletedAt())
                .status(report.status())
                .errorMessage(report.errorMessage())
                .summary(report.summary())
                .scanners(report.scanners())
                .findings(report.findings())
                .checksum(checksum)
                .build();

        if (reportsDir != null) {
            File summaryFile = new File(reportsDir, "summary.json");
            objectMapper.writerWithDefaultPrettyPrinter().writeValue(summaryFile, finalizedReport);
            log.info("Saved versioned ScanReport to {}: status={}, totalFindings={}, checksum={}",
                    summaryFile.getAbsolutePath(), statusStr, totalFindings, checksum);
        }

        return finalizedReport;
    }

    public ScanSummaryReport aggregateAndSave(
            UUID jobId,
            UUID qubeId,
            File reportsDir,
            List<ToolExecutionResult> toolResults
    ) throws IOException {

        List<ToolRunReport> toolRunReports = new ArrayList<>();
        List<NormalizedFinding> allRawFindings = new ArrayList<>();

        int succeededCount = 0;
        int failedCount = 0;

        for (ToolExecutionResult tr : toolResults) {
            if (tr.getStatus() == ToolExecutionStatus.SUCCEEDED) {
                succeededCount++;
                if (tr.getFindings() != null) {
                    allRawFindings.addAll(tr.getFindings());
                }
            } else {
                failedCount++;
            }

            toolRunReports.add(ToolRunReport.builder()
                    .toolName(tr.getToolName())
                    .status(tr.getStatus().name())
                    .durationMs(tr.getDurationMs())
                    .findingsCount(tr.getFindings() != null ? tr.getFindings().size() : 0)
                    .exitCode(tr.getExitCode())
                    .errorMessage(tr.getErrorMessage())
                    .build());
        }

        List<NormalizedFinding> deduplicated = normalizer.deduplicateFindings(allRawFindings);

        int critical = 0;
        int high = 0;
        int medium = 0;
        int low = 0;
        int info = 0;

        for (NormalizedFinding f : deduplicated) {
            FindingSeverity sev = normalizer.normalizeSeverity(f.severity());
            switch (sev) {
                case CRITICAL -> critical++;
                case HIGH -> high++;
                case MEDIUM -> medium++;
                case LOW -> low++;
                case INFO -> info++;
            }
        }

        int totalFindings = deduplicated.size();

        ScanStatus overallStatus;
        if (toolResults.isEmpty() || failedCount == toolResults.size()) {
            overallStatus = ScanStatus.FAILED;
        } else {
            overallStatus = ScanStatus.COMPLETED;
        }

        ScanSummaryReport report = ScanSummaryReport.builder()
                .jobId(jobId)
                .qubeId(qubeId)
                .status(overallStatus.name())
                .critical(critical)
                .high(high)
                .medium(medium)
                .low(low)
                .info(info)
                .totalFindings(totalFindings)
                .toolRuns(toolRunReports)
                .findings(deduplicated)
                .build();

        if (reportsDir != null) {
            File summaryFile = new File(reportsDir, "summary.json");
            objectMapper.writerWithDefaultPrettyPrinter().writeValue(summaryFile, report);
            log.info("Aggregated scan report saved to {}: status={}, totalFindings={}",
                    summaryFile.getAbsolutePath(), overallStatus, totalFindings);
        }

        return report;
    }
}

package net.jqube.scanner.models.report;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Builder;
import net.jqube.scanner.parsers.ReportChecksumUtil;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public record ScanReport(
        String schemaVersion,
        UUID scanId,
        UUID qubeId,
        Long repositoryId,
        String repositoryUrl,
        String branch,
        String commitSha,
        Instant scanStartedAt,
        Instant scanCompletedAt,
        String status,
        String errorMessage,
        ScanSummary summary,
        List<ScannerExecution> scanners,
        List<NormalizedFinding> findings,
        String checksum
) {
    public ScanReport {
        if (schemaVersion == null) schemaVersion = "1.0.0";
        if (scanners == null) scanners = Collections.emptyList();
        if (findings == null) findings = Collections.emptyList();
    }

    public String computeCalculatedChecksum() {
        int total = summary != null ? summary.totalFindings() : findings.size();
        List<ReportChecksumUtil.ScannerEntry> scannerEntries = scanners.stream()
                .map(s -> new ReportChecksumUtil.ScannerEntry(s.scanner(), s.status(), s.exitCode(), s.findingsCount()))
                .toList();

        List<ReportChecksumUtil.FindingEntry> findingEntries = findings.stream()
                .map(f -> new ReportChecksumUtil.FindingEntry(f.fingerprint(), f.scanner(), f.ruleId(), f.severity(), f.filePath(), f.lineStart()))
                .toList();

        return ReportChecksumUtil.calculateChecksum(
                schemaVersion,
                scanId != null ? scanId.toString() : "",
                commitSha,
                status,
                total,
                scannerEntries,
                findingEntries
        );
    }

    @Builder
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ScanSummary(
            int critical,
            int high,
            int medium,
            int low,
            int info,
            int totalFindings
    ) {}

    @Builder
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ScannerExecution(
            String scanner,
            String version,
            String status,
            Instant startedAt,
            Instant completedAt,
            Long durationMs,
            Integer findingsCount,
            Integer exitCode,
            String errorMessage
    ) {}

    @Builder
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record NormalizedFinding(
            String fingerprint,
            String scanner,
            String ruleId,
            String title,
            String description,
            String severity,
            String filePath,
            Integer lineStart,
            Integer lineEnd,
            String cwe,
            String cve,
            Double cvssScore,
            String remediation,
            String packageName,
            String installedVersion,
            String fixedVersion,
            String metadataJson
    ) {}
}

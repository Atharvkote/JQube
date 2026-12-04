package net.jqube.scanner.models.report;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Builder;

import java.util.List;
import java.util.UUID;

@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public record ScanSummaryReport(
        UUID jobId,
        UUID qubeId,
        String status,
        int critical,
        int high,
        int medium,
        int low,
        int info,
        int totalFindings,
        List<ToolRunReport> toolRuns,
        List<NormalizedFinding> findings
) {
    @Builder
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ToolRunReport(
            String toolName,
            String status,
            Long durationMs,
            Integer findingsCount,
            Integer exitCode,
            String errorMessage
    ) {}

    @Builder
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record NormalizedFinding(
            String scanner,
            String ruleId,
            String title,
            String description,
            String severity,
            String filePath,
            Integer lineStart,
            Integer lineEnd,
            String cve,
            String cwe,
            Double cvssScore,
            String remediation,
            String packageName,
            String installedVersion,
            String fixedVersion,
            String fingerprint,
            String metadataJson
    ) {}
}

package net.jqube.server.dtos.scans;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.Builder;

import java.util.List;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ScanSummaryReportDTO(
        UUID jobId,
        UUID qubeId,
        String status,
        int critical,
        int high,
        int medium,
        int low,
        int info,
        int totalFindings,
        List<ToolRunDTO> toolRuns,
        List<FindingDTO> findings
) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ToolRunDTO(
            String toolName,
            String status,
            Long durationMs,
            Integer findingsCount,
            Integer exitCode,
            String errorMessage
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record FindingDTO(
            String scanner,
            String ruleId,
            String title,
            String description,
            String severity,
            String filePath,
            Integer lineStart,
            Integer lineEnd,
            String cve,
            String packageName,
            String installedVersion,
            String fixedVersion,
            String fingerprint,
            String metadataJson
    ) {}
}

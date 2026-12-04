package net.jqube.server.dtos.responses;

import com.fasterxml.jackson.annotation.JsonInclude;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;

import java.time.Instant;
import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScanFindingResponseDTO(
        UUID id,
        UUID scanJobId,
        UUID qubeId,
        String qubeName,
        String toolName,
        String ruleId,
        String title,
        String description,
        FindingSeverity severity,
        String filePath,
        Integer lineStart,
        Integer lineEnd,
        String cve,
        String packageName,
        String installedVersion,
        String fixedVersion,
        String fingerprint,
        String metadataJson,
        FindingStatus status,
        Instant createdAt,
        String cwe,
        Double cvssScore,
        String remediation
) {
    public ScanFindingResponseDTO(
            UUID id,
            UUID scanJobId,
            UUID qubeId,
            String qubeName,
            String toolName,
            String ruleId,
            String title,
            String description,
            FindingSeverity severity,
            String filePath,
            Integer lineStart,
            Integer lineEnd,
            String cve,
            String packageName,
            String installedVersion,
            String fixedVersion,
            String fingerprint,
            String metadataJson,
            FindingStatus status,
            Instant createdAt
    ) {
        this(
                id, scanJobId, qubeId, qubeName, toolName, ruleId, title, description,
                severity, filePath, lineStart, lineEnd, cve, packageName, installedVersion,
                fixedVersion, fingerprint, metadataJson, status, createdAt, null, null, null
        );
    }
}

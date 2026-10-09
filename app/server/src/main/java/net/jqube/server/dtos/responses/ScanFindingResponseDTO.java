package net.jqube.server.dtos.responses;

import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;

import java.time.Instant;
import java.util.UUID;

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
        Instant createdAt
) {}

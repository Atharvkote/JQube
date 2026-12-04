package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.enums.EvidenceCheckType;

import java.time.Instant;
import java.util.UUID;

@Builder
public record VerificationEvidenceDTO(
        UUID id,
        UUID verificationRunId,
        EvidenceCheckType checkType,
        EvidenceCheckStatus status,
        String toolName,
        String toolVersion,
        String command,
        Integer exitCode,
        Instant startedAt,
        Instant completedAt,
        Long durationMs,
        String resultSummaryJson,
        String outputExcerpt,
        String artifactReference
) {}

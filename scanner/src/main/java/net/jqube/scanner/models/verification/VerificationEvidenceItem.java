package net.jqube.scanner.models.verification;

import lombok.Builder;
import net.jqube.scanner.enums.EvidenceCheckStatus;
import net.jqube.scanner.enums.EvidenceCheckType;

import java.time.Instant;

@Builder
public record VerificationEvidenceItem(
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

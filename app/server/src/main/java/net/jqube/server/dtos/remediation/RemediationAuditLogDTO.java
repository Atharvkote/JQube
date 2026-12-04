package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record RemediationAuditLogDTO(
        UUID id,
        UUID candidateId,
        UUID revisionId,
        String action,
        UUID actorId,
        String actorUsername,
        String decision,
        String message,
        String detailsJson,
        Instant createdAt
) {
}

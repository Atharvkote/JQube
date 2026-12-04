package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record PolicyExceptionDTO(
        UUID id,
        UUID qubeId,
        UUID findingId,
        String findingTitle,
        String findingCwe,
        String findingSeverity,
        String exceptionType,
        String reason,
        String justification,
        UUID approvedBy,
        String approvedByUsername,
        Instant expiresAt,
        String status,
        boolean isExpired,
        Instant createdAt,
        Instant updatedAt
) {}

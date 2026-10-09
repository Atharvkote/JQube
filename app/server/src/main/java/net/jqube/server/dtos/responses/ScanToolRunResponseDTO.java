package net.jqube.server.dtos.responses;

import net.jqube.server.enums.ToolExecutionStatus;

import java.time.Instant;
import java.util.UUID;

public record ScanToolRunResponseDTO(
        UUID id,
        UUID scanJobId,
        String toolName,
        ToolExecutionStatus status,
        Instant startedAt,
        Instant completedAt,
        Long durationMs,
        Integer findingsCount,
        Integer exitCode,
        String errorMessage
) {}

package net.jqube.server.dtos.responses;

import java.time.Instant;
import java.util.UUID;

public record ScanLogResponseDTO(
        UUID id,
        UUID scanJobId,
        UUID qubeId,
        String source,
        String logLevel,
        String eventType,
        String message,
        Instant timestamp,
        Long sequenceNum
) {}

package net.jqube.server.dtos.scans;

import java.time.Instant;

public record ScanClaimResponseDTO(
        boolean claimed,
        String status,
        Integer attempt,
        Instant leaseExpiresAt,
        String message
) {
}

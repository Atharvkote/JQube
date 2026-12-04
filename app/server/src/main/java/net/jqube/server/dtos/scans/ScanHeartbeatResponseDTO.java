package net.jqube.server.dtos.scans;

import java.time.Instant;

public record ScanHeartbeatResponseDTO(
        boolean renewed,
        Instant leaseExpiresAt,
        String message
) {
}

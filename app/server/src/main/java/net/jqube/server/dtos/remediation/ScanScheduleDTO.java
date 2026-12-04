package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record ScanScheduleDTO(
        UUID id,
        UUID qubeId,
        Boolean enabled,
        String cronExpression,
        String targetBranch,
        Instant lastRunAt,
        Instant nextRunAt,
        UUID lastScanJobId
) {
}

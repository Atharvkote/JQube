package net.jqube.server.dtos.scans;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

public record ScanClaimRequestDTO(
        @NotBlank(message = "workerId is required")
        String workerId,

        @Positive(message = "leaseDurationSeconds must be positive")
        Integer leaseDurationSeconds
) {
    public ScanClaimRequestDTO {
        if (leaseDurationSeconds == null || leaseDurationSeconds <= 0) {
            leaseDurationSeconds = 60;
        }
    }
}

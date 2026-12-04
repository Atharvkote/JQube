package net.jqube.server.dtos.scans;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;

public record ScanHeartbeatRequestDTO(
        @NotBlank(message = "workerId is required")
        String workerId,

        @Positive(message = "extensionSeconds must be positive")
        Integer extensionSeconds
) {
    public ScanHeartbeatRequestDTO {
        if (extensionSeconds == null || extensionSeconds <= 0) {
            extensionSeconds = 60;
        }
    }
}

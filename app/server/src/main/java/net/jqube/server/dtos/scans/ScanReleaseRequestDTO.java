package net.jqube.server.dtos.scans;

import jakarta.validation.constraints.NotBlank;

public record ScanReleaseRequestDTO(
        @NotBlank(message = "workerId is required")
        String workerId,

        String reason
) {
}

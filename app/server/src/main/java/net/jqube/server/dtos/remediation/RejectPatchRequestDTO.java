package net.jqube.server.dtos.remediation;

import jakarta.validation.constraints.NotBlank;

public record RejectPatchRequestDTO(
        @NotBlank(message = "Rejection reason must be provided")
        String reason
) {}

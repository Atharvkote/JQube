package net.jqube.server.dtos.remediation;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record GeneratePatchRequestDTO(
        @NotNull(message = "Finding ID must not be null")
        UUID findingId,
        String instructionOverride,
        String modelProvider
) {}

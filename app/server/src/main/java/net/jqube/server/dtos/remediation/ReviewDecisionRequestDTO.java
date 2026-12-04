package net.jqube.server.dtos.remediation;

import jakarta.validation.constraints.NotBlank;
import lombok.Builder;

@Builder
public record ReviewDecisionRequestDTO(
        @NotBlank(message = "Review decision is required (APPROVED or REJECTED)")
        String decision,
        String notes
) {}

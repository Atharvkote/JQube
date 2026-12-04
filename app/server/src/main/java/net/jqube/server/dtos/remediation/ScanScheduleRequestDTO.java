package net.jqube.server.dtos.remediation;

import jakarta.validation.constraints.NotBlank;
import lombok.Builder;

@Builder
public record ScanScheduleRequestDTO(
        Boolean enabled,
        @NotBlank(message = "Cron expression cannot be blank")
        String cronExpression,
        @NotBlank(message = "Target branch cannot be blank")
        String targetBranch
) {
}

package net.jqube.server.dtos.remediation;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;

public record CreateCampaignRequestDTO(
        @NotNull(message = "Qube ID must not be null")
        UUID qubeId,
        UUID scanJobId,
        @NotEmpty(message = "At least one finding ID must be selected")
        List<UUID> findingIds,
        String campaignName,
        String instructionOverride,
        String modelProvider,
        String targetBranch,
        String baseCommitSha
) {}

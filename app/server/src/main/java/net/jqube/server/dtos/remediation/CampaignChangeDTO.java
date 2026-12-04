package net.jqube.server.dtos.remediation;

import lombok.Builder;
import java.time.Instant;
import java.util.UUID;

@Builder
public record CampaignChangeDTO(
        UUID id,
        UUID campaignId,
        String filePath,
        String changeType,
        String originalContentHash,
        String newContentHash,
        String unifiedDiff,
        String patchStatus,
        Instant createdAt
) {}

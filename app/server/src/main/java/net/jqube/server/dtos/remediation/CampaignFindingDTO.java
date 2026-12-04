package net.jqube.server.dtos.remediation;

import lombok.Builder;
import java.time.Instant;
import java.util.UUID;

@Builder
public record CampaignFindingDTO(
        UUID id,
        UUID campaignId,
        UUID findingId,
        String findingTitle,
        String severity,
        String ruleId,
        String filePath,
        UUID candidateId,
        String status,
        String verificationResult,
        String failureReason,
        Instant createdAt
) {}

package net.jqube.server.dtos.remediation;

import lombok.Builder;
import java.time.Instant;
import java.util.UUID;

@Builder
public record CampaignEvidenceDTO(
        UUID id,
        UUID campaignId,
        UUID verificationRunId,
        String evidenceType,
        String evidenceReference,
        String checksum,
        String verificationStatus,
        String notes,
        Instant createdAt
) {}

package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record RemediationRegressionDTO(
        UUID id,
        UUID candidateId,
        UUID postMergeJobId,
        UUID findingId,
        String ruleId,
        String filePath,
        String severity,
        String title,
        String description,
        String mergeCommitSha,
        Instant createdAt
) {
}

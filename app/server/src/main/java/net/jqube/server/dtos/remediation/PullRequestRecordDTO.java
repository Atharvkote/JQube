package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.CIStatus;
import net.jqube.server.enums.PullRequestState;

import java.time.Instant;
import java.util.UUID;

@Builder
public record PullRequestRecordDTO(
        UUID id,
        UUID deliveryId,
        UUID candidateId,
        Long githubRepositoryId,
        String repositoryOwner,
        String repositoryName,
        Integer pullRequestNumber,
        String pullRequestUrl,
        String headSha,
        String baseSha,
        PullRequestState state,
        CIStatus ciStatus,
        String ciSummary,
        Boolean isStale,
        Instant mergedAt,
        Instant closedAt,
        String mergeCommitSha,
        String mergedBy,
        Instant createdAt,
        Instant updatedAt
) {
}

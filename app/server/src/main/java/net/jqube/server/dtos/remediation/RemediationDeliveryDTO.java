package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.DeliveryStatus;

import java.time.Instant;
import java.util.UUID;

@Builder
public record RemediationDeliveryDTO(
        UUID id,
        UUID candidateId,
        UUID revisionId,
        UUID verificationRunId,
        UUID qubeId,
        String repositoryOwner,
        String repositoryName,
        String baseBranch,
        String baseCommitSha,
        String branchName,
        String commitSha,
        String patchHash,
        DeliveryStatus status,
        String deliveryError,
        UUID deliveredByUserId,
        Instant createdAt,
        Instant updatedAt
) {
}

package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.PostMergeJobStatus;
import net.jqube.server.enums.PostMergeOutcome;

import java.time.Instant;
import java.util.UUID;

@Builder
public record PostMergeVerificationJobDTO(
        UUID id,
        UUID candidateId,
        UUID deliveryId,
        UUID prRecordId,
        UUID qubeId,
        UUID scanJobId,
        UUID baselineScanId,
        String mergeCommitSha,
        String baseCommitSha,
        PostMergeJobStatus status,
        PostMergeOutcome outcome,
        String comparisonSummaryJson,
        UUID resolvedFindingId,
        String failureReason,
        Instant createdAt,
        Instant updatedAt
) {
}

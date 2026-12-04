package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record RemediationRevisionDTO(
        UUID id,
        UUID candidateId,
        Integer revisionNumber,
        UUID scanJobId,
        UUID findingId,
        UUID qubeId,
        String baseCommitSha,
        String candidateSnapshotId,
        String filePath,
        String patchHash,
        String originalCode,
        String patchedCode,
        String unifiedDiff,
        String rationale,
        String agentModel,
        String agentVersion,
        Instant createdAt,
        UUID createdBy
) {}

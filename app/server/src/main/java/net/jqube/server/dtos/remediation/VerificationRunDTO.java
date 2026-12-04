package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.enums.VerificationStatus;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Builder
public record VerificationRunDTO(
        UUID id,
        UUID candidateId,
        UUID revisionId,
        Integer revisionNumber,
        VerificationStatus status,
        PolicyDecision policyDecision,
        String policyDecisionReason,
        String policyVersion,
        String baseCommitSha,
        String candidateSnapshotId,
        String patchHash,
        String evidenceChecksum,
        String verificationEngineVersion,
        Instant startedAt,
        Instant completedAt,
        Long durationMs,
        String failureReason,
        List<VerificationEvidenceDTO> evidenceList
) {}

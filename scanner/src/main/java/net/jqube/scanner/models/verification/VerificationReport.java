package net.jqube.scanner.models.verification;

import lombok.Builder;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Builder
public record VerificationReport(
        UUID candidateId,
        UUID revisionId,
        String baseCommitSha,
        String candidateSnapshotId,
        String patchHash,
        String evidenceChecksum,
        String verificationEngineVersion,
        Instant startedAt,
        Instant completedAt,
        Long durationMs,
        String failureReason,
        List<VerificationEvidenceItem> evidenceList
) {}

package net.jqube.server.dtos.remediation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Builder;
import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.enums.EvidenceCheckType;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Builder
public record VerificationExecutionReportDTO(
        @NotNull(message = "candidateId is required")
        UUID candidateId,

        UUID revisionId,

        @NotBlank(message = "baseCommitSha is required")
        String baseCommitSha,

        @NotBlank(message = "candidateSnapshotId is required")
        String candidateSnapshotId,

        @NotBlank(message = "patchHash is required")
        String patchHash,

        @NotBlank(message = "evidenceChecksum is required")
        String evidenceChecksum,

        String verificationEngineVersion,

        Instant startedAt,
        Instant completedAt,
        Long durationMs,
        String failureReason,

        @NotNull(message = "evidenceList is required")
        List<EvidenceItem> evidenceList
) {
    @Builder
    public record EvidenceItem(
            EvidenceCheckType checkType,
            EvidenceCheckStatus status,
            String toolName,
            String toolVersion,
            String command,
            Integer exitCode,
            Instant startedAt,
            Instant completedAt,
            Long durationMs,
            String resultSummaryJson,
            String outputExcerpt,
            String artifactReference
    ) {}
}

package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.enums.VerificationStatus;

import java.time.Instant;
import java.util.UUID;

@Builder
public record RemediationCandidateDTO(
        UUID id,
        UUID scanJobId,
        UUID qubeId,
        String qubeName,
        UUID findingId,
        String findingTitle,
        String findingSeverity,
        String ruleId,
        String cve,
        String baseCommitSha,
        RemediationStatus status,
        String title,
        String description,
        String filePath,
        String originalCode,
        String patchedCode,
        String unifiedDiff,
        String rationale,
        String patchHash,
        String modelProvider,
        String modelVersion,
        VerificationStatus verificationStatus,
        String verificationEvidenceJson,
        String verificationLogs,
        Boolean approved,
        Instant approvedAt,
        UUID approvedBy,
        String rejectionReason,
        String branchName,
        String commitSha,
        String pullRequestNumber,
        String pullRequestUrl,
        String errorMessage,
        Instant createdAt,
        Instant updatedAt
) {}

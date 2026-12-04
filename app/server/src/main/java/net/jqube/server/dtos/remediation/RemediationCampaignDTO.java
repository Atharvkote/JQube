package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.CampaignStatus;
import net.jqube.server.enums.PolicyDecision;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Builder
public record RemediationCampaignDTO(
        UUID id,
        UUID qubeId,
        String qubeName,
        String campaignName,
        String repositoryOwner,
        String repositoryName,
        String baseCommitSha,
        String targetBranch,
        String remediationBranch,
        CampaignStatus status,
        PolicyDecision policyDecision,
        String failureReason,
        Integer totalFindings,
        Integer successfulFindings,
        Integer failedFindings,
        Integer unresolvedFindings,
        String unifiedPatch,
        String patchSetHash,
        Integer pullRequestNumber,
        String pullRequestUrl,
        UUID createdBy,
        UUID approvedBy,
        Instant createdAt,
        Instant startedAt,
        Instant completedAt,
        Instant updatedAt,
        List<CampaignFindingDTO> findings,
        List<CampaignChangeDTO> changes,
        List<CampaignEvidenceDTO> evidence
) {}

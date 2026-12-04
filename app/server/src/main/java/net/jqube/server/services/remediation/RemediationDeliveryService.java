package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.CreatePullRequestRequestDTO;
import net.jqube.server.dtos.remediation.PullRequestRecordDTO;
import net.jqube.server.dtos.remediation.PullRequestResponseDTO;
import net.jqube.server.dtos.remediation.RemediationAuditLogDTO;
import net.jqube.server.dtos.remediation.RemediationDeliveryDTO;
import net.jqube.server.models.auth.User;

import java.util.List;
import java.util.UUID;

public interface RemediationDeliveryService {

    /**
     * Executes the end-to-end verified remediation delivery: validates revision integrity,
     * repository access, verifies base commit SHA against remote head, creates a collision-resistant branch,
     * commits the verified patch, and opens a GitHub Pull Request with rich evidence.
     */
    PullRequestResponseDTO deliverRemediation(UUID candidateId, CreatePullRequestRequestDTO request, User currentUser);

    /**
     * Retrieves the latest delivery record for a remediation candidate.
     */
    RemediationDeliveryDTO getDelivery(UUID candidateId);

    /**
     * Retrieves the Pull Request record with real-time CI status.
     */
    PullRequestRecordDTO getPullRequestRecord(UUID candidateId);

    /**
     * Retrieves the full audit history for a candidate.
     */
    List<RemediationAuditLogDTO> getAuditLogs(UUID candidateId);

    /**
     * Closes an active remediation delivery workflow.
     */
    void closeRemediation(UUID candidateId, String reason, User currentUser);
}

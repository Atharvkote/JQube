package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface RemediationService {

    RemediationCandidateDTO generatePatch(GeneratePatchRequestDTO request, String username);

    RemediationCandidateDTO getCandidate(UUID id, String username);

    List<RemediationCandidateDTO> getCandidatesByScan(UUID scanJobId, String username);

    List<RemediationCandidateDTO> getCandidatesByQube(UUID qubeId, String username);

    RemediationCandidateDTO getCandidateByFinding(UUID findingId, String username);

    Map<String, String> getCandidateDiff(UUID id, String username);

    VerificationResultDTO verifyCandidate(UUID id, String username);

    RemediationCandidateDTO approveCandidate(UUID id, ApprovePatchRequestDTO request, String username);

    RemediationCandidateDTO rejectCandidate(UUID id, RejectPatchRequestDTO request, String username);

    PullRequestResponseDTO createPullRequest(UUID id, CreatePullRequestRequestDTO request, String username);

    List<RemediationCandidateDTO> getRemediationHistory(String username);

    List<RemediationCandidateDTO> getPullRequests(String username);
}

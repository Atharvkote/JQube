package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface RemediationCampaignService {

    RemediationCampaignDTO createCampaign(CreateCampaignRequestDTO request, String username);

    RemediationCampaignDTO getCampaign(UUID campaignId, String username);

    List<RemediationCampaignDTO> getCampaignsByQube(UUID qubeId, String username);

    List<CampaignFindingDTO> getCampaignFindings(UUID campaignId, String username);

    List<CampaignChangeDTO> getCampaignChanges(UUID campaignId, String username);

    List<CampaignEvidenceDTO> getCampaignEvidence(UUID campaignId, String username);

    RemediationCampaignDTO generateCampaignPatches(UUID campaignId, String username);

    RemediationCampaignDTO triggerCampaignVerification(UUID campaignId, String username);

    RemediationCampaignDTO approveCampaign(UUID campaignId, String username);

    RemediationCampaignDTO createCampaignPullRequest(UUID campaignId, String username);

    Map<String, Object> getCampaignAnalysis(UUID campaignId, String username);

    Map<String, Object> getCampaignPlan(UUID campaignId, String username);

    Map<String, Object> getRepositoryFingerprint(UUID qubeId, String username);
}

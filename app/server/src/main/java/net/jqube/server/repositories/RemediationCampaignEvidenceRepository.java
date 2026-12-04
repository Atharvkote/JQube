package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationCampaignEvidence;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RemediationCampaignEvidenceRepository extends JpaRepository<RemediationCampaignEvidence, UUID> {
    List<RemediationCampaignEvidence> findByCampaignId(UUID campaignId);
}

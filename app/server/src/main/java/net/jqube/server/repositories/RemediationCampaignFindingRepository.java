package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationCampaignFinding;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RemediationCampaignFindingRepository extends JpaRepository<RemediationCampaignFinding, UUID> {
    List<RemediationCampaignFinding> findByCampaignId(UUID campaignId);
    Optional<RemediationCampaignFinding> findByCampaignIdAndFindingId(UUID campaignId, UUID findingId);
}

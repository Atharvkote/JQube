package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationCampaignChange;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RemediationCampaignChangeRepository extends JpaRepository<RemediationCampaignChange, UUID> {
    List<RemediationCampaignChange> findByCampaignId(UUID campaignId);
}

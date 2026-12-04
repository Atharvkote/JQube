package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationCampaignJob;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RemediationCampaignJobRepository extends JpaRepository<RemediationCampaignJob, UUID> {
    List<RemediationCampaignJob> findByCampaignIdOrderByCreatedAtDesc(UUID campaignId);
}

package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationCampaign;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RemediationCampaignRepository extends JpaRepository<RemediationCampaign, UUID> {
    Page<RemediationCampaign> findByQubeId(UUID qubeId, Pageable pageable);
    List<RemediationCampaign> findByQubeIdOrderByCreatedAtDesc(UUID qubeId);
    Optional<RemediationCampaign> findByIdAndQubeId(UUID id, UUID qubeId);
}

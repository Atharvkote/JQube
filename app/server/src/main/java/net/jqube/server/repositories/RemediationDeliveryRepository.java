package net.jqube.server.repositories;

import net.jqube.server.enums.DeliveryStatus;
import net.jqube.server.models.remediation.RemediationDelivery;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RemediationDeliveryRepository extends JpaRepository<RemediationDelivery, UUID> {

    List<RemediationDelivery> findByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    Optional<RemediationDelivery> findFirstByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    Optional<RemediationDelivery> findByBranchName(String branchName);

    List<RemediationDelivery> findByQubeIdOrderByCreatedAtDesc(UUID qubeId);

    List<RemediationDelivery> findByStatus(DeliveryStatus status);
}

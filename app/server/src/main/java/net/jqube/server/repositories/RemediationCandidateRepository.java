package net.jqube.server.repositories;

import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.models.remediation.RemediationCandidate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RemediationCandidateRepository extends JpaRepository<RemediationCandidate, UUID> {

    List<RemediationCandidate> findByScanJobIdOrderByCreatedAtDesc(UUID scanJobId);

    List<RemediationCandidate> findByQubeIdOrderByCreatedAtDesc(UUID qubeId);

    List<RemediationCandidate> findByQubeIdInOrderByCreatedAtDesc(List<UUID> qubeIds);

    List<RemediationCandidate> findByFindingIdOrderByCreatedAtDesc(UUID findingId);

    Optional<RemediationCandidate> findFirstByFindingIdOrderByCreatedAtDesc(UUID findingId);

    List<RemediationCandidate> findByStatus(RemediationStatus status);

    List<RemediationCandidate> findByPullRequestNumberIsNotNullOrderByCreatedAtDesc();

    List<RemediationCandidate> findByQubeIdInAndPullRequestNumberIsNotNullOrderByCreatedAtDesc(List<UUID> qubeIds);

    long countByQubeId(UUID qubeId);

    long countByQubeIdAndStatus(UUID qubeId, RemediationStatus status);
}

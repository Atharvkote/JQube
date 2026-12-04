package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationRevision;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RemediationRevisionRepository extends JpaRepository<RemediationRevision, UUID> {

    List<RemediationRevision> findByCandidateIdOrderByRevisionNumberDesc(UUID candidateId);

    Optional<RemediationRevision> findFirstByCandidateIdOrderByRevisionNumberDesc(UUID candidateId);

    Optional<RemediationRevision> findByCandidateIdAndPatchHash(UUID candidateId, String patchHash);

    Optional<RemediationRevision> findByCandidateIdAndRevisionNumber(UUID candidateId, Integer revisionNumber);
}

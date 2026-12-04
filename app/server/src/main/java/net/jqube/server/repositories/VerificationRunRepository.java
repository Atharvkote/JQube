package net.jqube.server.repositories;

import net.jqube.server.models.remediation.VerificationRun;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface VerificationRunRepository extends JpaRepository<VerificationRun, UUID> {

    List<VerificationRun> findByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    Optional<VerificationRun> findFirstByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    List<VerificationRun> findByRevisionIdOrderByCreatedAtDesc(UUID revisionId);

    Optional<VerificationRun> findFirstByRevisionIdOrderByCreatedAtDesc(UUID revisionId);

    Optional<VerificationRun> findFirstByCandidateIdAndPatchHashOrderByCreatedAtDesc(UUID candidateId, String patchHash);
}

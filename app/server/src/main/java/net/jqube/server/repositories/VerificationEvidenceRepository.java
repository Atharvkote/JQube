package net.jqube.server.repositories;

import net.jqube.server.enums.EvidenceCheckType;
import net.jqube.server.models.remediation.VerificationEvidence;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface VerificationEvidenceRepository extends JpaRepository<VerificationEvidence, UUID> {

    List<VerificationEvidence> findByVerificationRunIdOrderByStartedAtAsc(UUID verificationRunId);

    Optional<VerificationEvidence> findByVerificationRunIdAndCheckType(UUID verificationRunId, EvidenceCheckType checkType);
}

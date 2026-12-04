package net.jqube.server.repositories;

import net.jqube.server.models.remediation.PolicyException;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PolicyExceptionRepository extends JpaRepository<PolicyException, UUID> {
    List<PolicyException> findByQubeId(UUID qubeId);
    List<PolicyException> findByFindingId(UUID findingId);
    Optional<PolicyException> findFirstByFindingIdAndStatus(UUID findingId, String status);
    List<PolicyException> findByStatusAndExpiresAtBefore(String status, Instant threshold);
    List<PolicyException> findByQubeIdAndStatus(UUID qubeId, String status);
}

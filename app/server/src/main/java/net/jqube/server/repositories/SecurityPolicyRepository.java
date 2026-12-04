package net.jqube.server.repositories;

import net.jqube.server.models.remediation.SecurityPolicy;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SecurityPolicyRepository extends JpaRepository<SecurityPolicy, UUID> {
    List<SecurityPolicy> findByQubeId(UUID qubeId);
    Optional<SecurityPolicy> findFirstByQubeIdAndActiveTrue(UUID qubeId);
    Optional<SecurityPolicy> findFirstByQubeIdIsNullAndActiveTrue();
    List<SecurityPolicy> findByActiveTrue();
}

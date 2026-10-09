package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RemediationAuditLogRepository extends JpaRepository<RemediationAuditLog, UUID> {

    List<RemediationAuditLog> findByCandidateIdOrderByCreatedAtDesc(UUID candidateId);
}

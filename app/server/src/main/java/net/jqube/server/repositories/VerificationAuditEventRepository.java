package net.jqube.server.repositories;

import net.jqube.server.models.remediation.VerificationAuditEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface VerificationAuditEventRepository extends JpaRepository<VerificationAuditEvent, UUID> {
    List<VerificationAuditEvent> findByQubeIdOrderByCreatedAtDesc(UUID qubeId);
    List<VerificationAuditEvent> findByTargetTypeAndTargetIdOrderByCreatedAtDesc(String targetType, UUID targetId);
}

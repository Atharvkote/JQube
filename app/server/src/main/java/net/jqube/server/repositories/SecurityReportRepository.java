package net.jqube.server.repositories;

import net.jqube.server.models.remediation.SecurityReport;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface SecurityReportRepository extends JpaRepository<SecurityReport, UUID> {

    Optional<SecurityReport> findFirstByScanJobIdOrderByCreatedAtDesc(UUID scanJobId);

    Optional<SecurityReport> findFirstByQubeIdOrderByCreatedAtDesc(UUID qubeId);
}

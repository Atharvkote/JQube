package net.jqube.server.repositories;

import net.jqube.server.models.scans.ScanToolRun;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ScanToolRunRepository extends JpaRepository<ScanToolRun, UUID> {

    List<ScanToolRun> findByScanJobIdOrderByStartedAtAsc(UUID scanJobId);

    List<ScanToolRun> findByScanJobId(UUID scanJobId);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    void deleteByScanJobId(UUID scanJobId);
}

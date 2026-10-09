package net.jqube.server.repositories;

import net.jqube.server.models.scans.ScanLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ScanLogRepository extends JpaRepository<ScanLog, UUID> {

    List<ScanLog> findByScanJobIdOrderByTimestampAsc(UUID scanJobId);

    Page<ScanLog> findByScanJobIdOrderByTimestampAsc(UUID scanJobId, Pageable pageable);

    List<ScanLog> findByQubeIdOrderByTimestampAsc(UUID qubeId);

    Page<ScanLog> findByQubeIdOrderByTimestampAsc(UUID qubeId, Pageable pageable);
}

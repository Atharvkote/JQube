package net.jqube.server.repositories;

import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.models.scans.ScanFinding;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ScanFindingRepository extends JpaRepository<ScanFinding, UUID> {

    List<ScanFinding> findByScanJobId(UUID scanJobId);

    Page<ScanFinding> findByScanJobId(UUID scanJobId, Pageable pageable);

    List<ScanFinding> findByQubeId(UUID qubeId);

    List<ScanFinding> findByQubeIdOrderByCreatedAtDesc(UUID qubeId);

    List<ScanFinding> findByQubeIdAndToolNameIgnoreCaseOrderByCreatedAtDesc(UUID qubeId, String toolName);

    List<ScanFinding> findByScanJobIdAndToolNameIgnoreCase(UUID scanJobId, String toolName);

    List<ScanFinding> findByQubeIdInOrderByCreatedAtDesc(List<UUID> qubeIds);

    List<ScanFinding> findByScanJobIdAndSeverity(UUID scanJobId, FindingSeverity severity);

    boolean existsByScanJobIdAndFingerprint(UUID scanJobId, String fingerprint);

    long countByQubeId(UUID qubeId);

    long countByQubeIdAndStatus(UUID qubeId, net.jqube.server.enums.FindingStatus status);

    long countByQubeIdAndSeverity(UUID qubeId, FindingSeverity severity);

    List<ScanFinding> findByQubeIdAndStatus(UUID qubeId, net.jqube.server.enums.FindingStatus status);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    void deleteByScanJobId(UUID scanJobId);
}

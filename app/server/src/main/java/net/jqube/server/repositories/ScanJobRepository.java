package net.jqube.server.repositories;

import net.jqube.server.enums.ScanStatus;
import net.jqube.server.models.scans.ScanJob;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ScanJobRepository extends JpaRepository<ScanJob, UUID> {

    Optional<ScanJob> findFirstByQubeIdAndStatusOrderByCreatedAtDesc(
            UUID qubeId,
            ScanStatus status
    );

    Optional<ScanJob> findFirstByQubeIdOrderByCreatedAtDesc(
            UUID qubeId
    );

    List<ScanJob> findByQubeIdInOrderByCreatedAtDesc(
            List<UUID> qubeIds
    );

    List<ScanJob> findByQubeIdOrderByCreatedAtDesc(
            UUID qubeId
    );

    List<ScanJob> findByQubeIdAndStatusIn(UUID qubeId, List<ScanStatus> statuses);

    @Query(value = """
            SELECT * FROM scan_jobs
            WHERE status IN ('RUNNING', 'PROCESSING_RESULTS')
              AND lease_expires_at IS NOT NULL
              AND lease_expires_at <= :now
            ORDER BY created_at ASC
            LIMIT :limit
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<ScanJob> findExpiredRunningJobs(
            @Param("now") Instant now,
            @Param("limit") int limit
    );

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM ScanJob s WHERE s.id = :id")
    Optional<ScanJob> findByIdForUpdate(@Param("id") UUID id);

    long countByStatus(ScanStatus status);
}

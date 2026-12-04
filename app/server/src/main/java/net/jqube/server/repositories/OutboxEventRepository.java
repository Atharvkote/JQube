package net.jqube.server.repositories;

import net.jqube.server.enums.OutboxStatus;
import net.jqube.server.models.scans.OutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, UUID> {

    @Query(value = """
            SELECT * FROM outbox_events
            WHERE (status IN ('PENDING', 'RETRY_SCHEDULED') AND next_attempt_at <= :now)
               OR (status = 'PROCESSING' AND lock_expires_at <= :now)
            ORDER BY created_at ASC
            LIMIT :limit
            FOR UPDATE SKIP LOCKED
            """, nativeQuery = true)
    List<OutboxEvent> claimEventsForPublishing(
            @Param("now") Instant now,
            @Param("limit") int limit
    );

    List<OutboxEvent> findTop100ByStatusOrderByCreatedAtAsc(OutboxStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT ENTITY FROM OutboxEvent ENTITY WHERE ENTITY.id = :id AND ENTITY.status = :status")
    Optional<OutboxEvent> findByIdAndStatus(@Param("id") UUID id, @Param("status") OutboxStatus status);

    List<OutboxEvent> findByStatus(OutboxStatus status);

    long countByStatus(OutboxStatus status);

    @Modifying
    @Query("UPDATE OutboxEvent e SET e.status = :newStatus, e.nextAttemptAt = :now, e.attempts = 0 WHERE e.status = :oldStatus")
    int replayEventsByStatus(
            @Param("oldStatus") OutboxStatus oldStatus,
            @Param("newStatus") OutboxStatus newStatus,
            @Param("now") Instant now
    );
}

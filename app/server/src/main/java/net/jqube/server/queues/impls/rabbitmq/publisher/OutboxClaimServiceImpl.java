package net.jqube.server.queues.impls.rabbitmq.publisher;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.enums.OutboxStatus;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.repositories.OutboxEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class OutboxClaimServiceImpl implements OutboxClaimService {

    private final OutboxEventRepository outboxEventRepository;

    @Override
    @Transactional
    public List<OutboxEvent> claimBatch(String ownerId, int batchSize, int leaseSeconds) {
        Instant now = Instant.now();
        List<OutboxEvent> events = outboxEventRepository.claimEventsForPublishing(now, batchSize);
        if (events.isEmpty()) {
            return List.of();
        }

        List<OutboxEvent> claimed = new ArrayList<>(events.size());
        Instant lockExpiresAt = now.plusSeconds(leaseSeconds);

        for (OutboxEvent event : events) {
            event.setStatus(OutboxStatus.PROCESSING);
            event.setLockOwner(ownerId);
            event.setLockExpiresAt(lockExpiresAt);
            event.setAttempts(event.getAttempts() + 1);
            claimed.add(outboxEventRepository.save(event));
        }

        log.info("Claimed {} outbox events for publishing by owner={}", claimed.size(), ownerId);
        return claimed;
    }

    @Override
    @Transactional
    public void recordSuccess(UUID eventId) {
        Optional<OutboxEvent> eventOpt = outboxEventRepository.findById(eventId);
        if (eventOpt.isPresent()) {
            OutboxEvent event = eventOpt.get();
            event.setStatus(OutboxStatus.PUBLISHED);
            event.setPublishedAt(Instant.now());
            event.setLockOwner(null);
            event.setLockExpiresAt(null);
            event.setLastError(null);
            outboxEventRepository.save(event);
            log.info("Outbox event published and confirmed: id={}, aggregateId={}", event.getId(), event.getAggregateId());
        }
    }

    @Override
    @Transactional
    public void recordFailure(UUID eventId, String errorMessage, boolean permanent) {
        Optional<OutboxEvent> eventOpt = outboxEventRepository.findById(eventId);
        if (eventOpt.isPresent()) {
            OutboxEvent event = eventOpt.get();
            event.setLockOwner(null);
            event.setLockExpiresAt(null);
            event.setLastError(errorMessage != null && errorMessage.length() > 950
                    ? errorMessage.substring(0, 950) : errorMessage);

            int maxAttempts = event.getMaxAttempts() != null ? event.getMaxAttempts() : 5;
            if (permanent || event.getAttempts() >= maxAttempts) {
                event.setStatus(OutboxStatus.DEAD_LETTERED);
                log.error("Outbox event permanently failed / dead-lettered: id={}, attempts={}/{}, error={}",
                        event.getId(), event.getAttempts(), maxAttempts, errorMessage);
            } else {
                event.setStatus(OutboxStatus.RETRY_SCHEDULED);
                event.setNextAttemptAt(OutboxRetryPolicy.calculateNextAttempt(event.getAttempts()));
                log.warn("Outbox event scheduled for retry: id={}, attempt={}/{}, nextAttemptAt={}",
                        event.getId(), event.getAttempts(), maxAttempts, event.getNextAttemptAt());
            }
            outboxEventRepository.save(event);
        }
    }

    @Override
    @Transactional
    public void recordUnroutable(UUID eventId, String reason) {
        Optional<OutboxEvent> eventOpt = outboxEventRepository.findById(eventId);
        if (eventOpt.isPresent()) {
            OutboxEvent event = eventOpt.get();
            event.setStatus(OutboxStatus.DEAD_LETTERED);
            event.setLockOwner(null);
            event.setLockExpiresAt(null);
            event.setLastError("Unroutable message: " + reason);
            outboxEventRepository.save(event);
            log.error("Outbox event dead-lettered due to unroutable destination: id={}, reason={}", event.getId(), reason);
        }
    }

    @Override
    @Transactional
    public int replayDeadLetteredEvents() {
        int count = outboxEventRepository.replayEventsByStatus(
                OutboxStatus.DEAD_LETTERED,
                OutboxStatus.PENDING,
                Instant.now()
        );
        log.info("Replayed {} dead-lettered outbox events to PENDING", count);
        return count;
    }

    @Override
    @Transactional
    public int recoverExpiredClaims() {
        // Query PROCESSING events whose lock has expired
        List<OutboxEvent> processing = outboxEventRepository.findByStatus(OutboxStatus.PROCESSING);
        Instant now = Instant.now();
        int recovered = 0;
        for (OutboxEvent event : processing) {
            if (event.getLockExpiresAt() != null && event.getLockExpiresAt().isBefore(now)) {
                event.setStatus(OutboxStatus.RETRY_SCHEDULED);
                event.setLockOwner(null);
                event.setLockExpiresAt(null);
                event.setNextAttemptAt(now);
                outboxEventRepository.save(event);
                recovered++;
            }
        }
        if (recovered > 0) {
            log.warn("Recovered {} outbox events with expired locks back to RETRY_SCHEDULED", recovered);
        }
        return recovered;
    }
}

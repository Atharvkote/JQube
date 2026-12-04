package net.jqube.server.queues.impls.rabbitmq.publisher;

import net.jqube.server.models.scans.OutboxEvent;

import java.util.List;
import java.util.UUID;

public interface OutboxClaimService {

    List<OutboxEvent> claimBatch(String ownerId, int batchSize, int leaseSeconds);

    void recordSuccess(UUID eventId);

    void recordFailure(UUID eventId, String errorMessage, boolean permanent);

    void recordUnroutable(UUID eventId, String reason);

    int replayDeadLetteredEvents();

    int recoverExpiredClaims();
}

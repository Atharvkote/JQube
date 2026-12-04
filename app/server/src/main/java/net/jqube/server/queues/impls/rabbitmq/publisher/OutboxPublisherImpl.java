package net.jqube.server.queues.impls.rabbitmq.publisher;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.configs.properties.RabbitMQProperties;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.queues.publishers.OutboxPublisher;
import org.springframework.amqp.core.ReturnedMessage;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Slf4j
@Component
@RequiredArgsConstructor
public class OutboxPublisherImpl implements OutboxPublisher {

    private final OutboxClaimService outboxClaimService;
    private final RabbitTemplate rabbitTemplate;
    private final RabbitMQProperties rabbitMQProperties;
    private final ObjectMapper objectMapper;

    private final String publisherId = "outbox-publisher-" + UUID.randomUUID().toString().substring(0, 8);

    @Override
    public void publishPendingEvents() {
        // Step 1: Claim a batch atomically under a short database transaction
        List<OutboxEvent> claimedEvents = outboxClaimService.claimBatch(publisherId, 50, 60);
        if (claimedEvents.isEmpty()) {
            return;
        }

        // Step 2: Publish each event outside any database transaction
        for (OutboxEvent event : claimedEvents) {
            publishSingleEvent(event);
        }
    }

    private void publishSingleEvent(OutboxEvent event) {
        String exchange = rabbitMQProperties.getScanCommandExchange();
        String routingKey = "VerificationRequested".equalsIgnoreCase(event.getEventType())
                ? rabbitMQProperties.getVerificationRequestedRoutingKey()
                : rabbitMQProperties.getScanRequestedRoutingKey();

        CorrelationData correlationData = new CorrelationData(event.getId().toString());

        try {
            Object payloadObject = objectMapper.readValue(event.getPayload(), Object.class);

            log.info("Publishing outbox event to RabbitMQ: id={}, exchange={}, routingKey={}, publisherId={}",
                    event.getId(), exchange, routingKey, publisherId);

            rabbitTemplate.convertAndSend(exchange, routingKey, payloadObject, correlationData);

            // Await broker publisher confirmation (timeout after 5 seconds)
            CorrelationData.Confirm confirm = correlationData.getFuture().get(5, TimeUnit.SECONDS);

            if (confirm == null) {
                log.warn("Broker confirmation timed out for eventId={}", event.getId());
                outboxClaimService.recordFailure(event.getId(), "Publisher confirm timed out", false);
                return;
            }

            // Check if broker returned the message as unroutable
            ReturnedMessage returned = correlationData.getReturned();
            if (returned != null) {
                String returnReason = "Unroutable message: replyCode=" + returned.getReplyCode()
                        + ", replyText=" + returned.getReplyText()
                        + ", exchange=" + returned.getExchange()
                        + ", routingKey=" + returned.getRoutingKey();
                outboxClaimService.recordUnroutable(event.getId(), returnReason);
                return;
            }

            if (confirm.isAck()) {
                outboxClaimService.recordSuccess(event.getId());
            } else {
                String nackReason = confirm.getReason() != null ? confirm.getReason() : "Broker NACKed message";
                log.warn("Broker NACK received for eventId={}: {}", event.getId(), nackReason);
                outboxClaimService.recordFailure(event.getId(), nackReason, false);
            }

        } catch (Exception e) {
            boolean permanent = OutboxRetryPolicy.isPermanentFailure(e);
            log.error("Failed to publish outbox event: id={}, permanent={}, error={}",
                    event.getId(), permanent, e.getMessage(), e);
            outboxClaimService.recordFailure(event.getId(), e.getMessage(), permanent);
        }
    }

    @Override
    public int replayDeadLetteredEvents() {
        return outboxClaimService.replayDeadLetteredEvents();
    }
}

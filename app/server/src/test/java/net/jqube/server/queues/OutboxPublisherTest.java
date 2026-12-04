package net.jqube.server.queues;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.configs.properties.RabbitMQProperties;
import net.jqube.server.enums.OutboxStatus;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.queues.impls.rabbitmq.publisher.OutboxClaimService;
import net.jqube.server.queues.impls.rabbitmq.publisher.OutboxPublisherImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.core.ReturnedMessage;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OutboxPublisherTest {

    @Mock
    private OutboxClaimService outboxClaimService;

    @Mock
    private RabbitTemplate rabbitTemplate;

    private RabbitMQProperties properties;
    private ObjectMapper objectMapper;
    private OutboxPublisherImpl publisher;

    @BeforeEach
    void setUp() {
        properties = new RabbitMQProperties();
        objectMapper = new ObjectMapper();
        publisher = new OutboxPublisherImpl(outboxClaimService, rabbitTemplate, properties, objectMapper);
    }

    @Test
    @DisplayName("Successful broker publisher confirmation records success")
    void testPublishConfirmedSuccess() throws Exception {
        UUID eventId = UUID.randomUUID();
        OutboxEvent event = OutboxEvent.builder()
                .id(eventId)
                .aggregateType("ScanJob")
                .aggregateId(UUID.randomUUID())
                .eventType("ScanRequested")
                .payload("{\"key\":\"value\"}")
                .status(OutboxStatus.PROCESSING)
                .attempts(1)
                .maxAttempts(5)
                .build();

        when(outboxClaimService.claimBatch(anyString(), anyInt(), anyInt())).thenReturn(List.of(event));

        doAnswer(invocation -> {
            CorrelationData cd = invocation.getArgument(3);
            CorrelationData.Confirm confirm = new CorrelationData.Confirm(true, null);
            cd.getFuture().complete(confirm);
            return null;
        }).when(rabbitTemplate).convertAndSend(eq("jqube.scan.command"), eq("scan.requested"), any(Object.class), any(CorrelationData.class));

        publisher.publishPendingEvents();

        verify(outboxClaimService).recordSuccess(eventId);
        verify(outboxClaimService, never()).recordFailure(any(), any(), anyBoolean());
    }

    @Test
    @DisplayName("Broker NACK records failure with retry")
    void testBrokerNackRecordsFailure() throws Exception {
        UUID eventId = UUID.randomUUID();
        OutboxEvent event = OutboxEvent.builder()
                .id(eventId)
                .aggregateType("ScanJob")
                .aggregateId(UUID.randomUUID())
                .eventType("ScanRequested")
                .payload("{\"key\":\"value\"}")
                .status(OutboxStatus.PROCESSING)
                .attempts(1)
                .maxAttempts(5)
                .build();

        when(outboxClaimService.claimBatch(anyString(), anyInt(), anyInt())).thenReturn(List.of(event));

        doAnswer(invocation -> {
            CorrelationData cd = invocation.getArgument(3);
            CorrelationData.Confirm confirm = new CorrelationData.Confirm(false, "Queue disk full");
            cd.getFuture().complete(confirm);
            return null;
        }).when(rabbitTemplate).convertAndSend(eq("jqube.scan.command"), eq("scan.requested"), any(Object.class), any(CorrelationData.class));

        publisher.publishPendingEvents();

        verify(outboxClaimService).recordFailure(eq(eventId), contains("Queue disk full"), eq(false));
    }

    @Test
    @DisplayName("Unroutable returned message records unroutable dead-letter")
    void testUnroutableMessageRecordsUnroutable() throws Exception {
        UUID eventId = UUID.randomUUID();
        OutboxEvent event = OutboxEvent.builder()
                .id(eventId)
                .aggregateType("ScanJob")
                .aggregateId(UUID.randomUUID())
                .eventType("ScanRequested")
                .payload("{\"key\":\"value\"}")
                .status(OutboxStatus.PROCESSING)
                .attempts(1)
                .maxAttempts(5)
                .build();

        when(outboxClaimService.claimBatch(anyString(), anyInt(), anyInt())).thenReturn(List.of(event));

        doAnswer(invocation -> {
            CorrelationData cd = invocation.getArgument(3);
            ReturnedMessage returned = new ReturnedMessage(
                    new org.springframework.amqp.core.Message("{}".getBytes()),
                    312,
                    "NO_ROUTE",
                    "jqube.scan.command",
                    "scan.requested"
            );
            cd.setReturned(returned);
            cd.getFuture().complete(new CorrelationData.Confirm(true, null));
            return null;
        }).when(rabbitTemplate).convertAndSend(eq("jqube.scan.command"), eq("scan.requested"), any(Object.class), any(CorrelationData.class));

        publisher.publishPendingEvents();

        verify(outboxClaimService).recordUnroutable(eq(eventId), contains("NO_ROUTE"));
    }

    @Test
    @DisplayName("Malformed JSON payload records permanent failure")
    void testMalformedJsonRecordsPermanentFailure() {
        UUID eventId = UUID.randomUUID();
        OutboxEvent event = OutboxEvent.builder()
                .id(eventId)
                .aggregateType("ScanJob")
                .aggregateId(UUID.randomUUID())
                .eventType("ScanRequested")
                .payload("invalid json syntax {{{")
                .status(OutboxStatus.PROCESSING)
                .attempts(1)
                .maxAttempts(5)
                .build();

        when(outboxClaimService.claimBatch(anyString(), anyInt(), anyInt())).thenReturn(List.of(event));

        publisher.publishPendingEvents();

        verify(outboxClaimService).recordFailure(eq(eventId), anyString(), eq(true));
        verify(rabbitTemplate, never()).convertAndSend(anyString(), anyString(), any(Object.class), any(CorrelationData.class));
    }
}

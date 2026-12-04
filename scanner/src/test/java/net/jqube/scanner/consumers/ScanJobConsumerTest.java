package net.jqube.scanner.consumers;

import com.rabbitmq.client.Channel;
import net.jqube.scanner.enums.ScanType;
import net.jqube.scanner.enums.TriggerType;
import net.jqube.scanner.models.messages.ScanRequestedMessage;
import net.jqube.scanner.models.report.ScanClaimResult;
import net.jqube.scanner.services.ScanOrchestrator;
import net.jqube.scanner.services.ScannerWorkerIdentity;
import net.jqube.scanner.services.ServerIngestionClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ScanJobConsumerTest {

    @Mock
    private ScanOrchestrator scanOrchestrator;

    @Mock
    private ServerIngestionClient serverIngestionClient;

    @Mock
    private Channel channel;

    private ScannerWorkerIdentity workerIdentity;
    private ScanJobConsumer consumer;

    @BeforeEach
    void setUp() {
        workerIdentity = new ScannerWorkerIdentity("test-worker-1");
        consumer = new ScanJobConsumer(scanOrchestrator, serverIngestionClient, workerIdentity);
    }

    private ScanRequestedMessage createMessage(UUID jobId) {
        return new ScanRequestedMessage(
                UUID.randomUUID(),
                jobId,
                UUID.randomUUID(),
                1L,
                "https://github.com/octocat/Hello-World.git",
                "main",
                "abc1234",
                ScanType.ALL,
                TriggerType.MANUAL,
                Instant.now()
        );
    }

    @Test
    @DisplayName("Successful distributed claim ACKs message and executes scan orchestration")
    void testConsumeScanJobSuccessClaimAcksMessage() throws IOException {
        UUID jobId = UUID.randomUUID();
        ScanRequestedMessage message = createMessage(jobId);

        when(serverIngestionClient.claimJob(eq(jobId), eq("test-worker-1"), anyInt()))
                .thenReturn(ScanClaimResult.of(true, "CLAIMED", 1, Instant.now().plusSeconds(60), "OK"));

        consumer.consumeScanJob(message, channel, 42L);

        verify(channel).basicAck(42L, false);
        verify(scanOrchestrator).orchestrate(message, 1);
        verify(channel, never()).basicReject(anyLong(), anyBoolean());
        verify(channel, never()).basicNack(anyLong(), anyBoolean(), anyBoolean());
    }

    @Test
    @DisplayName("Duplicate message for already COMPLETED scan is ACKed without re-executing scan")
    void testConsumeScanJobAlreadyCompletedAcksWithoutExecuting() throws IOException {
        UUID jobId = UUID.randomUUID();
        ScanRequestedMessage message = createMessage(jobId);

        when(serverIngestionClient.claimJob(eq(jobId), eq("test-worker-1"), anyInt()))
                .thenReturn(ScanClaimResult.of(false, "ALREADY_COMPLETED", 1, null, "Already completed"));

        consumer.consumeScanJob(message, channel, 43L);

        verify(channel).basicAck(43L, false);
        verify(scanOrchestrator, never()).orchestrate(any(), any());
        verify(channel, never()).basicReject(anyLong(), anyBoolean());
    }

    @Test
    @DisplayName("Duplicate delivery with active lease held by another worker is ACKed to prevent concurrent execution")
    void testConsumeScanJobActiveLeaseHeldAcksWithoutExecuting() throws IOException {
        UUID jobId = UUID.randomUUID();
        ScanRequestedMessage message = createMessage(jobId);

        when(serverIngestionClient.claimJob(eq(jobId), eq("test-worker-1"), anyInt()))
                .thenReturn(ScanClaimResult.of(false, "ACTIVE_LEASE_HELD", 1, Instant.now().plusSeconds(60), "Active lease"));

        consumer.consumeScanJob(message, channel, 44L);

        verify(channel).basicAck(44L, false);
        verify(scanOrchestrator, never()).orchestrate(any(), any());
    }

    @Test
    @DisplayName("Transient server error when claiming NACKs with requeue for retry")
    void testConsumeScanJobTransientServerErrorNacksWithRequeue() throws IOException {
        UUID jobId = UUID.randomUUID();
        ScanRequestedMessage message = createMessage(jobId);

        when(serverIngestionClient.claimJob(eq(jobId), eq("test-worker-1"), anyInt()))
                .thenReturn(ScanClaimResult.of(false, "TRANSIENT_SERVER_ERROR", null, null, "Connection refused"));

        consumer.consumeScanJob(message, channel, 45L);

        verify(channel).basicNack(45L, false, true);
        verify(channel, never()).basicAck(anyLong(), anyBoolean());
        verify(scanOrchestrator, never()).orchestrate(any(), any());
    }

    @Test
    @DisplayName("Scan with exhausted retry budget is rejected to DLQ")
    void testConsumeScanJobMaxAttemptsExhaustedRejectsToDlq() throws IOException {
        UUID jobId = UUID.randomUUID();
        ScanRequestedMessage message = createMessage(jobId);

        when(serverIngestionClient.claimJob(eq(jobId), eq("test-worker-1"), anyInt()))
                .thenReturn(ScanClaimResult.of(false, "MAX_ATTEMPTS_EXHAUSTED", 3, null, "Retries exhausted"));

        consumer.consumeScanJob(message, channel, 46L);

        verify(channel).basicReject(46L, false);
        verify(channel, never()).basicAck(anyLong(), anyBoolean());
        verify(scanOrchestrator, never()).orchestrate(any(), any());
    }

    @Test
    @DisplayName("Null message or null jobId is rejected without requeue (DLQ)")
    void testConsumeScanJobNullMessageRejectsWithoutRequeue() throws IOException {
        consumer.consumeScanJob(null, channel, 99L);
        verify(channel).basicReject(99L, false);

        ScanRequestedMessage nullJobIdMessage = createMessage(null);
        consumer.consumeScanJob(nullJobIdMessage, channel, 100L);
        verify(channel).basicReject(100L, false);

        verify(serverIngestionClient, never()).claimJob(any(), any(), anyInt());
        verify(scanOrchestrator, never()).orchestrate(any(), any());
    }
}

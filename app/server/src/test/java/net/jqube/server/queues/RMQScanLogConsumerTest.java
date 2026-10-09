package net.jqube.server.queues;

import net.jqube.server.models.scans.ScanLog;
import net.jqube.server.queues.impls.rabbitmq.consumer.RMQScanLogConsumer;
import net.jqube.server.queues.message.ScanLogMessage;
import net.jqube.server.repositories.ScanLogRepository;
import net.jqube.server.services.scan.SseLogService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RMQScanLogConsumerTest {

    @Mock
    private SseLogService sseLogService;

    @Mock
    private ScanLogRepository scanLogRepository;

    private RMQScanLogConsumer consumer;

    @BeforeEach
    void setUp() {
        consumer = new RMQScanLogConsumer(sseLogService, scanLogRepository);
    }

    @Test
    void testConsumeLogEmitsSseAndSavesLog() {
        UUID qubeId = UUID.randomUUID();
        UUID jobId = UUID.randomUUID();

        ScanLogMessage msg = new ScanLogMessage(
                qubeId,
                jobId,
                "SEMGREP",
                "INFO",
                "TOOL_STARTED",
                "Starting Semgrep analysis...",
                Instant.now()
        );

        consumer.consumeLog(msg);

        verify(sseLogService).emitLog(qubeId, "Starting Semgrep analysis...");

        ArgumentCaptor<ScanLog> captor = ArgumentCaptor.forClass(ScanLog.class);
        verify(scanLogRepository).save(captor.capture());

        ScanLog saved = captor.getValue();
        assertEquals(qubeId, saved.getQubeId());
        assertEquals(jobId, saved.getScanJobId());
        assertEquals("SEMGREP", saved.getSource());
        assertEquals("Starting Semgrep analysis...", saved.getMessage());
    }

    @Test
    void testConsumeLogIgnoresNullMessage() {
        consumer.consumeLog(null);
        verify(sseLogService, never()).emitLog(any(), any());
        verify(scanLogRepository, never()).save(any());
    }
}

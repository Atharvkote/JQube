package net.jqube.server.queues;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.queues.impls.rabbitmq.consumer.RMQScanJobConsumer;
import net.jqube.server.queues.message.ScanCompletedMessage;
import net.jqube.server.repositories.*;
import net.jqube.server.services.scan.SseLogService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RMQScanJobConsumerTest {

    @Mock
    private ScanJobRepository scanJobRepository;
    @Mock
    private ScanToolRunRepository scanToolRunRepository;
    @Mock
    private ScanFindingRepository scanFindingRepository;
    @Mock
    private QubeMetricsRepository qubeMetricsRepository;
    @Mock
    private PipelineExecutionRepository pipelineExecutionRepository;
    @Mock
    private PipelineStageExecutionRepository pipelineStageExecutionRepository;
    @Mock
    private net.jqube.server.services.remediation.SecurityPolicyService securityPolicyService;
    @Mock
    private SseLogService sseLogService;

    private RMQScanJobConsumer consumer;

    @BeforeEach
    void setUp() {
        consumer = new RMQScanJobConsumer(
                scanJobRepository,
                scanToolRunRepository,
                scanFindingRepository,
                qubeMetricsRepository,
                pipelineExecutionRepository,
                pipelineStageExecutionRepository,
                securityPolicyService,
                sseLogService,
                new ObjectMapper()
        );
    }

    @Test
    void testHandleScanCompletedUpdatesJobAndClosesSse() {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ScanJob job = ScanJob.builder()
                .id(jobId)
                .qubeId(qubeId)
                .status(ScanStatus.QUEUED)
                .build();

        when(scanJobRepository.findById(jobId)).thenReturn(Optional.of(job));

        ScanCompletedMessage message = new ScanCompletedMessage(
                UUID.randomUUID(),
                jobId,
                qubeId,
                1L,
                "abc1234",
                "COMPLETED",
                1, 2, 3, 4,
                null, // no local file in this test
                Instant.now(),
                null
        );

        consumer.handleScanCompleted(message);

        verify(scanJobRepository).save(job);
        verify(sseLogService).complete(qubeId);
    }

    @Test
    void testHandleScanCompletedIgnoresDuplicateCompletion() {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ScanJob job = ScanJob.builder()
                .id(jobId)
                .qubeId(qubeId)
                .status(ScanStatus.COMPLETED) // already completed
                .build();

        when(scanJobRepository.findById(jobId)).thenReturn(Optional.of(job));

        ScanCompletedMessage message = new ScanCompletedMessage(
                UUID.randomUUID(),
                jobId,
                qubeId,
                1L,
                "abc1234",
                "COMPLETED",
                1, 2, 3, 4,
                null,
                Instant.now(),
                null
        );

        consumer.handleScanCompleted(message);

        // Should not re-save or mutate already completed job
        verify(scanJobRepository, never()).save(any());
    }
}

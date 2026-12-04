package net.jqube.server.services.scan;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.queues.impls.rabbitmq.publisher.OutboxClaimService;
import net.jqube.server.repositories.OutboxEventRepository;
import net.jqube.server.repositories.QubeRepository;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.services.scan.impls.ScanRecoveryServiceImpl;
import net.jqube.server.services.scan.SseLogService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ScanRecoveryServiceTest {

    @Mock
    private ScanJobRepository scanJobRepository;

    @Mock
    private OutboxEventRepository outboxEventRepository;

    @Mock
    private QubeRepository qubeRepository;

    @Mock
    private OutboxClaimService outboxClaimService;

    @Mock
    private SseLogService sseLogService;

    private ScanRecoveryService recoveryService;

    @BeforeEach
    void setUp() {
        ObjectMapper objectMapper = new ObjectMapper();
        objectMapper.registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());

        recoveryService = new ScanRecoveryServiceImpl(
                scanJobRepository,
                outboxEventRepository,
                qubeRepository,
                outboxClaimService,
                sseLogService,
                objectMapper
        );
    }

    @Test
    @DisplayName("Abandoned scan with remaining retry budget is requeued and outbox event created")
    void testRecoverAbandonedScanWithRemainingAttempts() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ScanJob job = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .status(ScanStatus.RUNNING)
                .workerId("crashed-worker")
                .leaseExpiresAt(Instant.now().minusSeconds(100))
                .attempt(1)
                .maxAttempts(3)
                .commitSha("abc1234")
                .build();

        Qube qube = Qube.builder()
                .id(qubeId)
                .githubRepositoryId(101L)
                .cloneUrl("https://github.com/org/repo.git")
                .targetBranch("main")
                .build();

        when(scanJobRepository.findExpiredRunningJobs(any(Instant.class), eq(50)))
                .thenReturn(List.of(job));
        when(qubeRepository.findById(qubeId)).thenReturn(Optional.of(qube));

        int recovered = recoveryService.recoverAbandonedScans();

        assertThat(recovered).isEqualTo(1);
        assertThat(job.getStatus()).isEqualTo(ScanStatus.QUEUED);
        assertThat(job.getWorkerId()).isNull();
        assertThat(job.getLeaseExpiresAt()).isNull();

        verify(scanJobRepository).save(job);
        verify(outboxEventRepository).save(any(OutboxEvent.class));
    }

    @Test
    @DisplayName("Abandoned scan with exhausted retry budget transitions to FAILED and closes SSE")
    void testRecoverAbandonedScanWithExhaustedAttemptsFails() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ScanJob job = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .status(ScanStatus.RUNNING)
                .workerId("crashed-worker")
                .leaseExpiresAt(Instant.now().minusSeconds(100))
                .attempt(3)
                .maxAttempts(3)
                .build();

        when(scanJobRepository.findExpiredRunningJobs(any(Instant.class), eq(50)))
                .thenReturn(List.of(job));

        int recovered = recoveryService.recoverAbandonedScans();

        assertThat(recovered).isEqualTo(0);
        assertThat(job.getStatus()).isEqualTo(ScanStatus.FAILED);
        assertThat(job.getErrorMessage()).contains("Execution lease expired and maximum retry attempts exhausted");

        verify(scanJobRepository).save(job);
        verify(sseLogService).complete(qubeId);
        verify(outboxEventRepository, never()).save(any(OutboxEvent.class));
    }
}

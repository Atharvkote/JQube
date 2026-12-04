package net.jqube.server.services.scan;

import net.jqube.server.dtos.scans.*;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.services.scan.impls.ScanExecutionCoordinationServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ScanExecutionCoordinationServiceTest {

    @Mock
    private ScanJobRepository scanJobRepository;

    private ScanExecutionCoordinationService coordinationService;

    @BeforeEach
    void setUp() {
        coordinationService = new ScanExecutionCoordinationServiceImpl(scanJobRepository);
    }

    @Test
    @DisplayName("Claiming eligible QUEUED scan succeeds and sets RUNNING state with lease")
    void testClaimEligibleJobSucceeds() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.QUEUED)
                .attempt(0)
                .maxAttempts(3)
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));
        when(scanJobRepository.save(any(ScanJob.class))).thenAnswer(i -> i.getArgument(0));

        ScanClaimRequestDTO request = new ScanClaimRequestDTO("worker-1", 60);
        ScanClaimResponseDTO response = coordinationService.claimJob(scanId, request);

        assertThat(response.claimed()).isTrue();
        assertThat(response.status()).isEqualTo("CLAIMED");
        assertThat(response.attempt()).isEqualTo(1);
        assertThat(job.getStatus()).isEqualTo(ScanStatus.RUNNING);
        assertThat(job.getWorkerId()).isEqualTo("worker-1");
        assertThat(job.getLeaseExpiresAt()).isNotNull();
        verify(scanJobRepository).save(job);
    }

    @Test
    @DisplayName("Claiming already COMPLETED scan is rejected with ALREADY_COMPLETED")
    void testClaimCompletedJobRejected() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.COMPLETED)
                .attempt(1)
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));

        ScanClaimRequestDTO request = new ScanClaimRequestDTO("worker-2", 60);
        ScanClaimResponseDTO response = coordinationService.claimJob(scanId, request);

        assertThat(response.claimed()).isFalse();
        assertThat(response.status()).isEqualTo("ALREADY_COMPLETED");
        verify(scanJobRepository, never()).save(any());
    }

    @Test
    @DisplayName("Claiming scan with active lease by another worker is rejected with ACTIVE_LEASE_HELD")
    void testClaimActiveLeaseRejected() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.RUNNING)
                .workerId("worker-1")
                .leaseExpiresAt(Instant.now().plusSeconds(120))
                .attempt(1)
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));

        ScanClaimRequestDTO request = new ScanClaimRequestDTO("worker-2", 60);
        ScanClaimResponseDTO response = coordinationService.claimJob(scanId, request);

        assertThat(response.claimed()).isFalse();
        assertThat(response.status()).isEqualTo("ACTIVE_LEASE_HELD");
        verify(scanJobRepository, never()).save(any());
    }

    @Test
    @DisplayName("Reclaiming by same worker extends active lease")
    void testReclaimBySameWorkerRenews() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.RUNNING)
                .workerId("worker-1")
                .leaseExpiresAt(Instant.now().plusSeconds(30))
                .attempt(1)
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));
        when(scanJobRepository.save(any(ScanJob.class))).thenAnswer(i -> i.getArgument(0));

        ScanClaimRequestDTO request = new ScanClaimRequestDTO("worker-1", 90);
        ScanClaimResponseDTO response = coordinationService.claimJob(scanId, request);

        assertThat(response.claimed()).isTrue();
        assertThat(response.status()).isEqualTo("CLAIMED");
        verify(scanJobRepository).save(job);
    }

    @Test
    @DisplayName("Claiming scan with expired lease succeeds")
    void testClaimExpiredLeaseSucceeds() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.RUNNING)
                .workerId("crashed-worker")
                .leaseExpiresAt(Instant.now().minusSeconds(10))
                .attempt(1)
                .maxAttempts(3)
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));
        when(scanJobRepository.save(any(ScanJob.class))).thenAnswer(i -> i.getArgument(0));

        ScanClaimRequestDTO request = new ScanClaimRequestDTO("worker-2", 60);
        ScanClaimResponseDTO response = coordinationService.claimJob(scanId, request);

        assertThat(response.claimed()).isTrue();
        assertThat(response.attempt()).isEqualTo(2);
        assertThat(job.getWorkerId()).isEqualTo("worker-2");
    }

    @Test
    @DisplayName("Heartbeat renewal succeeds for active worker")
    void testHeartbeatSucceeds() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.RUNNING)
                .workerId("worker-1")
                .leaseExpiresAt(Instant.now().plusSeconds(30))
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));
        when(scanJobRepository.save(any(ScanJob.class))).thenAnswer(i -> i.getArgument(0));

        ScanHeartbeatRequestDTO request = new ScanHeartbeatRequestDTO("worker-1", 60);
        ScanHeartbeatResponseDTO response = coordinationService.renewHeartbeat(scanId, request);

        assertThat(response.renewed()).isTrue();
        verify(scanJobRepository).save(job);
    }

    @Test
    @DisplayName("Heartbeat rejected when workerId does not match")
    void testHeartbeatWorkerMismatchRejected() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.RUNNING)
                .workerId("worker-1")
                .leaseExpiresAt(Instant.now().plusSeconds(30))
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));

        ScanHeartbeatRequestDTO request = new ScanHeartbeatRequestDTO("impostor-worker", 60);
        ScanHeartbeatResponseDTO response = coordinationService.renewHeartbeat(scanId, request);

        assertThat(response.renewed()).isFalse();
        verify(scanJobRepository, never()).save(any());
    }

    @Test
    @DisplayName("Release claim by current worker resets scan to QUEUED")
    void testReleaseClaimResetsToQueued() {
        UUID scanId = UUID.randomUUID();
        ScanJob job = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.RUNNING)
                .workerId("worker-1")
                .leaseExpiresAt(Instant.now().plusSeconds(30))
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(job));
        when(scanJobRepository.save(any(ScanJob.class))).thenAnswer(i -> i.getArgument(0));

        ScanReleaseRequestDTO request = new ScanReleaseRequestDTO("worker-1", "Shutdown");
        ScanReleaseResponseDTO response = coordinationService.releaseClaim(scanId, request);

        assertThat(response.released()).isTrue();
        assertThat(job.getStatus()).isEqualTo(ScanStatus.QUEUED);
        assertThat(job.getWorkerId()).isNull();
        assertThat(job.getLeaseExpiresAt()).isNull();
        verify(scanJobRepository).save(job);
    }
}

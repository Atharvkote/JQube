package net.jqube.server.services.scan.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.scans.*;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.services.scan.ScanExecutionCoordinationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ScanExecutionCoordinationServiceImpl implements ScanExecutionCoordinationService {

    private final ScanJobRepository scanJobRepository;

    @Override
    @Transactional
    public ScanClaimResponseDTO claimJob(UUID scanId, ScanClaimRequestDTO request) {
        Optional<ScanJob> jobOpt = scanJobRepository.findById(scanId);
        if (jobOpt.isEmpty()) {
            return new ScanClaimResponseDTO(false, "NOT_FOUND", null, null, "Scan job not found: " + scanId);
        }

        ScanJob job = jobOpt.get();
        Instant now = Instant.now();
        String workerId = request.workerId();

        // 1. Scan already completed
        if (job.getStatus() == ScanStatus.COMPLETED) {
            log.info("Claim rejected for scanId={}: already COMPLETED", scanId);
            return new ScanClaimResponseDTO(false, "ALREADY_COMPLETED", job.getAttempt(), null, "Scan already completed");
        }

        // 2. Active lease held by another worker
        if ((job.getStatus() == ScanStatus.RUNNING || job.getStatus() == ScanStatus.PROCESSING_RESULTS)
                && job.getLeaseExpiresAt() != null
                && job.getLeaseExpiresAt().isAfter(now)) {

            if (workerId.equals(job.getWorkerId())) {
                job.setLastHeartbeatAt(now);
                job.setLeaseExpiresAt(now.plusSeconds(request.leaseDurationSeconds()));
                scanJobRepository.save(job);
                log.info("Claim renewed for same worker: scanId={}, workerId={}, leaseExpiresAt={}",
                        scanId, workerId, job.getLeaseExpiresAt());
                return new ScanClaimResponseDTO(true, "CLAIMED", job.getAttempt(), job.getLeaseExpiresAt(), "Lease renewed");
            }

            log.warn("Claim rejected for scanId={}: active lease held by worker={} until {}",
                    scanId, job.getWorkerId(), job.getLeaseExpiresAt());
            return new ScanClaimResponseDTO(false, "ACTIVE_LEASE_HELD", job.getAttempt(), job.getLeaseExpiresAt(),
                    "Active lease held by worker " + job.getWorkerId());
        }

        // 3. Retry budget exhausted
        int currentAttempt = job.getAttempt() != null ? job.getAttempt() : 0;
        int maxAttempts = job.getMaxAttempts() != null ? job.getMaxAttempts() : 3;
        if (job.getStatus() == ScanStatus.FAILED && currentAttempt >= maxAttempts) {
            log.warn("Claim rejected for scanId={}: max attempts exhausted ({}/{})",
                    scanId, currentAttempt, maxAttempts);
            return new ScanClaimResponseDTO(false, "MAX_ATTEMPTS_EXHAUSTED", currentAttempt, null,
                    "Scan retry budget exhausted");
        }

        // 4. Grant claim
        int newAttempt = currentAttempt + 1;
        job.setStatus(ScanStatus.RUNNING);
        job.setWorkerId(workerId);
        job.setAttempt(newAttempt);
        job.setStartedAt(job.getStartedAt() != null ? job.getStartedAt() : now);
        job.setLastHeartbeatAt(now);
        job.setLeaseExpiresAt(now.plusSeconds(request.leaseDurationSeconds()));
        job.setErrorMessage(null);
        scanJobRepository.save(job);

        log.info("Scan job successfully claimed: scanId={}, workerId={}, attempt={}, leaseExpiresAt={}",
                scanId, workerId, newAttempt, job.getLeaseExpiresAt());

        return new ScanClaimResponseDTO(true, "CLAIMED", newAttempt, job.getLeaseExpiresAt(), "Claim successful");
    }

    @Override
    @Transactional
    public ScanHeartbeatResponseDTO renewHeartbeat(UUID scanId, ScanHeartbeatRequestDTO request) {
        Optional<ScanJob> jobOpt = scanJobRepository.findById(scanId);
        if (jobOpt.isEmpty()) {
            return new ScanHeartbeatResponseDTO(false, null, "Scan job not found");
        }

        ScanJob job = jobOpt.get();
        Instant now = Instant.now();
        String workerId = request.workerId();

        if (job.getStatus() == ScanStatus.COMPLETED) {
            return new ScanHeartbeatResponseDTO(false, null, "Scan already completed");
        }

        if (job.getWorkerId() == null || !job.getWorkerId().equals(workerId)) {
            log.warn("Heartbeat rejected for scanId={}: workerId mismatch (expected={}, received={})",
                    scanId, job.getWorkerId(), workerId);
            return new ScanHeartbeatResponseDTO(false, null, "Worker ID mismatch: expected " + job.getWorkerId());
        }

        job.setLastHeartbeatAt(now);
        job.setLeaseExpiresAt(now.plusSeconds(request.extensionSeconds()));
        scanJobRepository.save(job);

        log.debug("Heartbeat renewed for scanId={}, workerId={}, leaseExpiresAt={}",
                scanId, workerId, job.getLeaseExpiresAt());

        return new ScanHeartbeatResponseDTO(true, job.getLeaseExpiresAt(), "Heartbeat renewed");
    }

    @Override
    @Transactional
    public ScanReleaseResponseDTO releaseClaim(UUID scanId, ScanReleaseRequestDTO request) {
        Optional<ScanJob> jobOpt = scanJobRepository.findById(scanId);
        if (jobOpt.isEmpty()) {
            return new ScanReleaseResponseDTO(false, "Scan job not found");
        }

        ScanJob job = jobOpt.get();
        String workerId = request.workerId();

        if (workerId.equals(job.getWorkerId()) && job.getStatus() != ScanStatus.COMPLETED) {
            job.setWorkerId(null);
            job.setLeaseExpiresAt(null);
            if (job.getStatus() == ScanStatus.RUNNING || job.getStatus() == ScanStatus.PROCESSING_RESULTS) {
                job.setStatus(ScanStatus.QUEUED);
            }
            scanJobRepository.save(job);
            log.info("Scan lease released by worker: scanId={}, workerId={}, reason={}",
                    scanId, workerId, request.reason());
            return new ScanReleaseResponseDTO(true, "Lease released successfully");
        }

        return new ScanReleaseResponseDTO(false, "Cannot release lease: not current lease holder");
    }
}

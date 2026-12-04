package net.jqube.server.services.scan.impls;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.enums.OutboxStatus;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.queues.impls.rabbitmq.publisher.OutboxClaimService;
import net.jqube.server.queues.message.ScanRequestedMessage;
import net.jqube.server.repositories.OutboxEventRepository;
import net.jqube.server.repositories.QubeRepository;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.services.scan.ScanRecoveryService;
import net.jqube.server.services.scan.SseLogService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ScanRecoveryServiceImpl implements ScanRecoveryService {

    private final ScanJobRepository scanJobRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final QubeRepository qubeRepository;
    private final OutboxClaimService outboxClaimService;
    private final SseLogService sseLogService;
    private final ObjectMapper objectMapper;

    @Override
    @Transactional
    public int recoverAbandonedScans() {
        Instant now = Instant.now();
        List<ScanJob> expiredJobs = scanJobRepository.findExpiredRunningJobs(now, 50);
        if (expiredJobs.isEmpty()) {
            return 0;
        }

        int recoveredCount = 0;
        for (ScanJob job : expiredJobs) {
            int attempt = job.getAttempt() != null ? job.getAttempt() : 0;
            int maxAttempts = job.getMaxAttempts() != null ? job.getMaxAttempts() : 3;

            if (attempt < maxAttempts) {
                // Recover and requeue
                job.setStatus(ScanStatus.QUEUED);
                String prevWorker = job.getWorkerId();
                job.setWorkerId(null);
                job.setLeaseExpiresAt(null);
                scanJobRepository.save(job);

                // Publish a recovery outbox event
                requeueScanJob(job);
                recoveredCount++;

                log.warn("Recovered abandoned scan job with expired lease: scanId={}, previousWorker={}, attempt={}/{}",
                        job.getId(), prevWorker, attempt, maxAttempts);
            } else {
                // Retry budget exhausted -> mark FAILED
                job.setStatus(ScanStatus.FAILED);
                job.setErrorMessage("Execution lease expired and maximum retry attempts exhausted (worker crashed or unreachable)");
                job.setCompletedAt(now);
                job.setWorkerId(null);
                job.setLeaseExpiresAt(null);
                scanJobRepository.save(job);

                if (job.getQubeId() != null) {
                    sseLogService.complete(job.getQubeId());
                }

                log.error("Abandoned scan job permanently failed (max attempts exhausted): scanId={}, attempts={}/{}",
                        job.getId(), attempt, maxAttempts);
            }
        }

        return recoveredCount;
    }

    private void requeueScanJob(ScanJob job) {
        try {
            Optional<Qube> qubeOpt = qubeRepository.findById(job.getQubeId());
            if (qubeOpt.isEmpty()) {
                log.error("Cannot requeue scan job: qube not found for qubeId={}", job.getQubeId());
                return;
            }
            Qube qube = qubeOpt.get();

            ScanRequestedMessage message = new ScanRequestedMessage(
                    UUID.randomUUID(),
                    job.getId(),
                    qube.getId(),
                    qube.getGithubRepositoryId(),
                    qube.getCloneUrl(),
                    qube.getTargetBranch(),
                    job.getCommitSha(),
                    job.getScanType(),
                    job.getTriggerType(),
                    Instant.now()
            );

            String payload = objectMapper.writeValueAsString(message);
            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .aggregateType("ScanJob")
                    .aggregateId(job.getId())
                    .eventType("ScanRequested")
                    .payload(payload)
                    .status(OutboxStatus.PENDING)
                    .attempts(0)
                    .maxAttempts(5)
                    .nextAttemptAt(Instant.now())
                    .build();

            outboxEventRepository.save(outboxEvent);
            log.info("Recovery outbox event created for scanId={}", job.getId());
        } catch (Exception e) {
            log.error("Failed to create recovery outbox event for scanId={}: {}", job.getId(), e.getMessage(), e);
        }
    }

    @Override
    @Transactional
    public int recoverExpiredOutboxClaims() {
        return outboxClaimService.recoverExpiredClaims();
    }
}

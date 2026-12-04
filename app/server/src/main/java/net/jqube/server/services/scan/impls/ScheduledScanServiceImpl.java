package net.jqube.server.services.scan.impls;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.ScanScheduleDTO;
import net.jqube.server.dtos.remediation.ScanScheduleRequestDTO;
import net.jqube.server.dtos.responses.ScanJobResponseDTO;
import net.jqube.server.enums.OutboxStatus;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.ScanType;
import net.jqube.server.enums.TriggerType;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.mappers.ScanMapper;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.models.scans.ScanSchedule;
import net.jqube.server.queues.message.ScanRequestedMessage;
import net.jqube.server.repositories.OutboxEventRepository;
import net.jqube.server.repositories.QubeRepository;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.repositories.ScanScheduleRepository;
import net.jqube.server.services.scan.ScheduledScanService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ScheduledScanServiceImpl implements ScheduledScanService {

    private final QubeRepository qubeRepository;
    private final ScanScheduleRepository scheduleRepository;
    private final ScanJobRepository scanJobRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final ScanMapper scanMapper;
    private final ObjectMapper objectMapper;

    @Override
    @Transactional(readOnly = true)
    public ScanScheduleDTO getSchedule(UUID qubeId) {
        Qube qube = qubeRepository.findById(qubeId)
                .filter(q -> !q.getIsDeleted())
                .orElseThrow(() -> new QubeNotFoundException("Qube not found: " + qubeId));

        ScanSchedule schedule = scheduleRepository.findByQubeId(qube.getId())
                .orElseGet(() -> ScanSchedule.builder()
                        .qube(qube)
                        .enabled(true)
                        .cronExpression("0 0 * * * ?")
                        .targetBranch(qube.getTargetBranch() != null ? qube.getTargetBranch() : "main")
                        .nextRunAt(Instant.now().plus(Duration.ofHours(24)))
                        .build());

        return toDTO(schedule);
    }

    @Override
    @Transactional
    public ScanScheduleDTO updateSchedule(UUID qubeId, ScanScheduleRequestDTO request) {
        Qube qube = qubeRepository.findById(qubeId)
                .filter(q -> !q.getIsDeleted())
                .orElseThrow(() -> new QubeNotFoundException("Qube not found: " + qubeId));

        ScanSchedule schedule = scheduleRepository.findByQubeId(qube.getId())
                .orElseGet(() -> ScanSchedule.builder()
                        .qube(qube)
                        .createdAt(Instant.now())
                        .build());

        schedule.setEnabled(Boolean.TRUE.equals(request.enabled()));
        schedule.setCronExpression(request.cronExpression() != null ? request.cronExpression().trim() : "0 0 * * * ?");
        schedule.setTargetBranch(request.targetBranch() != null ? request.targetBranch().trim() : qube.getTargetBranch());
        schedule.setNextRunAt(schedule.getEnabled() ? Instant.now().plus(Duration.ofHours(24)) : null);
        schedule.setUpdatedAt(Instant.now());

        ScanSchedule saved = scheduleRepository.save(schedule);
        log.info("Updated scan schedule for qubeId={}: enabled={}, cron={}, targetBranch={}",
                qubeId, saved.getEnabled(), saved.getCronExpression(), saved.getTargetBranch());
        return toDTO(saved);
    }

    @Override
    @Transactional
    public ScanJobResponseDTO triggerScanNow(UUID qubeId) {
        Qube qube = qubeRepository.findById(qubeId)
                .filter(q -> !q.getIsDeleted())
                .orElseThrow(() -> new QubeNotFoundException("Qube not found: " + qubeId));

        ScanSchedule schedule = scheduleRepository.findByQubeId(qube.getId())
                .orElseGet(() -> scheduleRepository.save(ScanSchedule.builder()
                        .qube(qube)
                        .enabled(true)
                        .cronExpression("0 0 * * * ?")
                        .targetBranch(qube.getTargetBranch() != null ? qube.getTargetBranch() : "main")
                        .nextRunAt(Instant.now().plus(Duration.ofHours(24)))
                        .build()));

        ScanJob scanJob = enqueueScanJob(qube, schedule.getTargetBranch(), TriggerType.SCHEDULED);
        schedule.setLastRunAt(Instant.now());
        schedule.setLastScanJob(scanJob);
        scheduleRepository.save(schedule);

        return scanMapper.toResponseDTO(scanJob);
    }

    @Override
    @Scheduled(fixedDelay = 60000)
    @Transactional
    public void executeScheduledScans() {
        Instant now = Instant.now();
        List<ScanSchedule> pendingSchedules = scheduleRepository.findByEnabledTrueAndNextRunAtBefore(now);
        if (pendingSchedules.isEmpty()) {
            return;
        }

        log.info("Found {} scheduled scan(s) due for execution", pendingSchedules.size());
        for (ScanSchedule schedule : pendingSchedules) {
            try {
                Qube qube = schedule.getQube();
                if (qube == null || Boolean.TRUE.equals(qube.getIsDeleted())) {
                    continue;
                }

                // Prevent overloading: check if active scan is already queued or running
                List<ScanJob> activeJobs = scanJobRepository.findByQubeIdAndStatusIn(
                        qube.getId(),
                        List.of(ScanStatus.QUEUED, ScanStatus.RUNNING, ScanStatus.PROCESSING_RESULTS)
                );
                if (!activeJobs.isEmpty()) {
                    log.info("Skipping scheduled scan for qubeId={} because a scan is already in progress: jobId={}",
                            qube.getId(), activeJobs.get(0).getId());
                    // Push next run back by 1 hour
                    schedule.setNextRunAt(now.plus(Duration.ofHours(1)));
                    scheduleRepository.save(schedule);
                    continue;
                }

                ScanJob scanJob = enqueueScanJob(qube, schedule.getTargetBranch(), TriggerType.SCHEDULED);
                schedule.setLastRunAt(now);
                schedule.setLastScanJob(scanJob);
                schedule.setNextRunAt(now.plus(Duration.ofHours(24)));
                schedule.setUpdatedAt(now);
                scheduleRepository.save(schedule);

                log.info("Executed scheduled scan for qubeId={}: scanJobId={}", qube.getId(), scanJob.getId());
            } catch (Exception e) {
                log.error("Failed to execute scheduled scan for scheduleId={}: {}", schedule.getId(), e.getMessage(), e);
            }
        }
    }

    private ScanJob enqueueScanJob(Qube qube, String targetBranch, TriggerType triggerType) {
        String branch = (targetBranch != null && !targetBranch.isBlank()) ? targetBranch.trim() : "main";

        ScanJob scanJob = ScanJob.builder()
                .qubeId(qube.getId())
                .repositoryId(qube.getGithubRepositoryId())
                .commitSha("HEAD")
                .scanType(ScanType.ALL)
                .triggerType(triggerType)
                .status(ScanStatus.QUEUED)
                .attempt(0)
                .build();
        ScanJob savedJob = scanJobRepository.save(scanJob);

        ScanRequestedMessage message = new ScanRequestedMessage(
                UUID.randomUUID(),
                savedJob.getId(),
                qube.getId(),
                qube.getGithubRepositoryId(),
                qube.getCloneUrl(),
                branch,
                "HEAD",
                ScanType.ALL,
                triggerType,
                Instant.now()
        );

        try {
            String payload = objectMapper.writeValueAsString(message);
            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .aggregateType("ScanJob")
                    .aggregateId(savedJob.getId())
                    .eventType("ScanRequested")
                    .payload(payload)
                    .status(OutboxStatus.PENDING)
                    .attempts(0)
                    .maxAttempts(5)
                    .nextAttemptAt(Instant.now())
                    .build();
            outboxEventRepository.save(outboxEvent);
        } catch (Exception e) {
            log.error("Failed to serialize scan request for jobId={}", savedJob.getId(), e);
            throw new RuntimeException("Failed to enqueue scheduled scan", e);
        }

        return savedJob;
    }

    private ScanScheduleDTO toDTO(ScanSchedule s) {
        return ScanScheduleDTO.builder()
                .id(s.getId())
                .qubeId(s.getQube().getId())
                .enabled(s.getEnabled())
                .cronExpression(s.getCronExpression())
                .targetBranch(s.getTargetBranch())
                .lastRunAt(s.getLastRunAt())
                .nextRunAt(s.getNextRunAt())
                .lastScanJobId(s.getLastScanJob() != null ? s.getLastScanJob().getId() : null)
                .build();
    }
}

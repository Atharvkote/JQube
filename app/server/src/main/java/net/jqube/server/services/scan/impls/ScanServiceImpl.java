package net.jqube.server.services.scan.impls;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.requests.ScanRequestDTO;
import net.jqube.server.dtos.responses.*;
import net.jqube.server.enums.OutboxStatus;
import net.jqube.server.enums.QubeAuthorities;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.ScanType;
import net.jqube.server.enums.TriggerType;
import net.jqube.server.exceptions.qube.AccessDeniedException;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.mappers.ScanMapper;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.qube.QubeMember;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.repositories.*;
import net.jqube.server.security.qube.QubeAuthorizationService;
import net.jqube.server.services.scan.ScanService;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
@Transactional
@RequiredArgsConstructor
public class ScanServiceImpl implements ScanService {

    private final ObjectMapper objectMapper;
    private final QubeRepository qubeRepository;
    private final UserRepository userRepository;
    private final ScanJobRepository scanJobRepository;
    private final ScanToolRunRepository scanToolRunRepository;
    private final ScanFindingRepository scanFindingRepository;
    private final ScanLogRepository scanLogRepository;
    private final QubeMemberRepository qubeMemberRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final ScanMapper scanMapper;
    private final QubeAuthorizationService qubeAuthorizationService;

    @Override
    public ScanJobResponseDTO startScan(UUID qubeId, ScanRequestDTO request) {
        log.info("Starting scan for qube: id={}, commit={}", qubeId, request.commitSha());

        User currentUser = getCurrentUser();

        Qube qube = qubeRepository.findById(qubeId)
                .filter(q -> !q.getIsDeleted())
                .orElseThrow(() ->
                        new QubeNotFoundException("Qube not found or has been deleted: " + qubeId)
                );

        QubeMember member = qubeMemberRepository
                .findByQubeIdAndUserIdAndActiveTrue(qubeId, currentUser.getId())
                .orElseThrow(() ->
                        new AccessDeniedException("You are not an active member of this Qube")
                );

        qubeAuthorizationService.requirePermission(member, QubeAuthorities.START_SCAN);

        ScanType scanType = request.scanType() != null ? request.scanType() : ScanType.ALL;
        String commitSha = (request.commitSha() != null && !request.commitSha().isBlank())
                ? request.commitSha().trim()
                : "HEAD";

        ScanJob scanJob = ScanJob.builder()
                .qubeId(qube.getId())
                .repositoryId(qube.getGithubRepositoryId())
                .commitSha(commitSha)
                .scanType(scanType)
                .triggerType(TriggerType.MANUAL)
                .status(ScanStatus.QUEUED)
                .attempt(0)
                .build();

        scanJob.setCreatedBy(currentUser.getId());

        ScanJob savedScanJob = scanJobRepository.save(scanJob);

        // Persist initial Evidence Gate commands if configured
        if (request.installCommand() != null || request.buildCommand() != null || request.runCommand() != null || request.testCommand() != null) {
            try {
                scanLogRepository.save(net.jqube.server.models.scans.ScanLog.builder()
                        .qubeId(qube.getId())
                        .scanJobId(savedScanJob.getId())
                        .source("EVIDENCE_GATE")
                        .logLevel("INFO")
                        .eventType("PIPELINE_INIT")
                        .message(String.format("[EVIDENCE GATE] Configured pipeline commands accepted -> Install: '%s', Build: '%s', Run: '%s', Test: '%s'",
                                request.installCommand() != null ? request.installCommand() : "default",
                                request.buildCommand() != null ? request.buildCommand() : "default",
                                request.runCommand() != null ? request.runCommand() : "default",
                                request.testCommand() != null ? request.testCommand() : "default"))
                        .timestamp(Instant.now())
                        .build());
            } catch (Exception ex) {
                log.warn("Failed to persist command initialization log: {}", ex.getMessage());
            }
        }

        net.jqube.server.queues.message.ScanRequestedMessage message = new net.jqube.server.queues.message.ScanRequestedMessage(
                UUID.randomUUID(),
                savedScanJob.getId(),
                qube.getId(),
                qube.getGithubRepositoryId(),
                qube.getCloneUrl(),
                qube.getTargetBranch(),
                commitSha,
                scanType,
                TriggerType.MANUAL,
                Instant.now()
        );

        try {
            String payload = objectMapper.writeValueAsString(message);

            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .aggregateType("ScanJob")
                    .aggregateId(savedScanJob.getId())
                    .eventType("ScanRequested")
                    .payload(payload)
                    .status(OutboxStatus.PENDING)
                    .attempts(0)
                    .maxAttempts(5)
                    .nextAttemptAt(Instant.now())
                    .build();

            outboxEventRepository.save(outboxEvent);

            log.info("Scan queued successfully: jobId={}, qubeId={}", savedScanJob.getId(), qubeId);
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize scan request message: jobId={}", savedScanJob.getId(), e);
            throw new RuntimeException("Failed to queue scan request", e);
        }

        return scanMapper.toResponseDTO(savedScanJob);
    }

    @Override
    @Transactional(readOnly = true)
    public ScanJobResponseDTO getScanJob(UUID jobId) {
        log.debug("Fetching scan job: id={}", jobId);

        ScanJob scanJob = getAuthorizedScanJob(jobId);
        return scanMapper.toResponseDTO(scanJob);
    }

    @Override
    @Transactional(readOnly = true)
    public ScanDetailResponseDTO getScanJobDetail(UUID jobId) {
        ScanJob scanJob = getAuthorizedScanJob(jobId);
        return buildScanDetail(scanJob);
    }

    @Override
    @Transactional(readOnly = true)
    public ScanDetailResponseDTO getLatestScanForQube(UUID qubeId) {
        User currentUser = getCurrentUser();
        validateQubeMembership(qubeId, currentUser.getId());

        ScanJob latest = scanJobRepository.findFirstByQubeIdOrderByCreatedAtDesc(qubeId)
                .orElseThrow(() -> new QubeNotFoundException("No scan found for qube: " + qubeId));

        return buildScanDetail(latest);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanSummaryResponseDTO> getAllScans() {
        User currentUser = getCurrentUser();
        List<QubeMember> memberships = qubeMemberRepository.findAllByUserIdAndActiveTrue(currentUser.getId());
        if (memberships.isEmpty()) {
            return List.of();
        }
        List<UUID> qubeIds = memberships.stream()
                .filter(m -> m.getQube() != null && !Boolean.TRUE.equals(m.getQube().getIsDeleted()))
                .map(m -> m.getQube().getId())
                .toList();
        if (qubeIds.isEmpty()) {
            return List.of();
        }
        Map<UUID, String> qubeNames = memberships.stream()
                .filter(m -> m.getQube() != null && !Boolean.TRUE.equals(m.getQube().getIsDeleted()))
                .collect(Collectors.toMap(m -> m.getQube().getId(), m -> m.getQube().getName(), (a, b) -> a));

        return scanJobRepository.findByQubeIdInOrderByCreatedAtDesc(qubeIds).stream()
                .map(job -> mapToSummaryDTO(job, qubeNames.getOrDefault(job.getQubeId(), "Unknown")))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanSummaryResponseDTO> getQubeScans(UUID qubeId) {
        User currentUser = getCurrentUser();
        validateQubeMembership(qubeId, currentUser.getId());

        Qube qube = qubeRepository.findById(qubeId).orElse(null);
        if (qube == null || Boolean.TRUE.equals(qube.getIsDeleted())) {
            return List.of();
        }
        String qubeName = qube.getName();

        return scanJobRepository.findByQubeIdOrderByCreatedAtDesc(qubeId).stream()
                .map(job -> mapToSummaryDTO(job, qubeName))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanFindingResponseDTO> getAllFindings() {
        User currentUser = getCurrentUser();
        List<QubeMember> memberships = qubeMemberRepository.findAllByUserIdAndActiveTrue(currentUser.getId());
        if (memberships.isEmpty()) {
            return List.of();
        }
        List<UUID> qubeIds = memberships.stream()
                .filter(m -> m.getQube() != null && !Boolean.TRUE.equals(m.getQube().getIsDeleted()))
                .map(m -> m.getQube().getId())
                .toList();
        if (qubeIds.isEmpty()) {
            return List.of();
        }
        Map<UUID, String> qubeNames = memberships.stream()
                .filter(m -> m.getQube() != null && !Boolean.TRUE.equals(m.getQube().getIsDeleted()))
                .collect(Collectors.toMap(m -> m.getQube().getId(), m -> m.getQube().getName(), (a, b) -> a));

        return scanFindingRepository.findByQubeIdInOrderByCreatedAtDesc(qubeIds).stream()
                .map(f -> mapToFindingDTO(f, qubeNames.getOrDefault(f.getQubeId(), "Unknown")))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanFindingResponseDTO> getQubeFindings(UUID qubeId) {
        return getQubeFindings(qubeId, null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanFindingResponseDTO> getQubeFindings(UUID qubeId, String scanner) {
        User currentUser = getCurrentUser();
        validateQubeMembership(qubeId, currentUser.getId());

        Qube qube = qubeRepository.findById(qubeId).orElse(null);
        if (qube == null || Boolean.TRUE.equals(qube.getIsDeleted())) {
            return List.of();
        }
        String qubeName = qube.getName();

        List<ScanFinding> findings;
        if (scanner != null && !scanner.isBlank()) {
            findings = scanFindingRepository.findByQubeIdAndToolNameIgnoreCaseOrderByCreatedAtDesc(qubeId, scanner.trim());
        } else {
            findings = scanFindingRepository.findByQubeIdOrderByCreatedAtDesc(qubeId);
        }

        return findings.stream()
                .map(f -> mapToFindingDTO(f, qubeName))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public ScanFindingResponseDTO getFindingById(UUID findingId) {
        ScanFinding finding = scanFindingRepository.findById(findingId)
                .orElseThrow(() -> new QubeNotFoundException("Finding not found: " + findingId));

        User currentUser = getCurrentUser();
        validateQubeMembership(finding.getQubeId(), currentUser.getId());

        Qube qube = qubeRepository.findById(finding.getQubeId()).orElse(null);
        String qubeName = qube != null ? qube.getName() : "Unknown";

        return mapToFindingDTO(finding, qubeName);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanFindingResponseDTO> getScanFindings(UUID jobId) {
        return getScanFindings(jobId, null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanFindingResponseDTO> getScanFindings(UUID jobId, String scanner) {
        ScanJob scanJob = getAuthorizedScanJob(jobId);
        Qube qube = qubeRepository.findById(scanJob.getQubeId()).orElse(null);
        String qubeName = qube != null ? qube.getName() : "Unknown";

        List<ScanFinding> findings;
        if (scanner != null && !scanner.isBlank()) {
            findings = scanFindingRepository.findByScanJobIdAndToolNameIgnoreCase(scanJob.getId(), scanner.trim());
        } else {
            findings = scanFindingRepository.findByScanJobId(scanJob.getId());
        }

        return findings.stream()
                .map(f -> mapToFindingDTO(f, qubeName))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanToolRunResponseDTO> getScanToolRuns(UUID jobId) {
        ScanJob scanJob = getAuthorizedScanJob(jobId);
        return scanToolRunRepository.findByScanJobIdOrderByStartedAtAsc(scanJob.getId()).stream()
                .map(tr -> new ScanToolRunResponseDTO(
                        tr.getId(),
                        tr.getScanJob().getId(),
                        tr.getToolName(),
                        tr.getStatus(),
                        tr.getStartedAt(),
                        tr.getCompletedAt(),
                        tr.getDurationMs(),
                        tr.getFindingsCount(),
                        tr.getExitCode(),
                        tr.getErrorMessage()
                ))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanLogResponseDTO> getScanLogs(UUID jobId) {
        return getScanLogs(jobId, null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanLogResponseDTO> getScanLogs(UUID jobId, String scanner) {
        ScanJob scanJob = getAuthorizedScanJob(jobId);
        List<net.jqube.server.models.scans.ScanLog> logs;
        if (scanner != null && !scanner.isBlank()) {
            logs = scanLogRepository.findByScanJobIdAndSourceIgnoreCaseOrderByTimestampAsc(scanJob.getId(), scanner.trim());
        } else {
            logs = scanLogRepository.findByScanJobIdOrderByTimestampAsc(scanJob.getId());
        }

        return logs.stream()
                .map(l -> new ScanLogResponseDTO(
                        l.getId(),
                        l.getScanJobId(),
                        l.getQubeId(),
                        l.getSource(),
                        l.getLogLevel(),
                        l.getEventType(),
                        l.getMessage(),
                        l.getTimestamp(),
                        l.getSequenceNum()
                ))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanLogResponseDTO> getQubeLogs(UUID qubeId) {
        return getQubeLogs(qubeId, null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScanLogResponseDTO> getQubeLogs(UUID qubeId, String scanner) {
        User currentUser = getCurrentUser();
        validateQubeMembership(qubeId, currentUser.getId());

        List<net.jqube.server.models.scans.ScanLog> logs;
        if (scanner != null && !scanner.isBlank()) {
            logs = scanLogRepository.findByQubeIdAndSourceIgnoreCaseOrderByTimestampAsc(qubeId, scanner.trim());
        } else {
            logs = scanLogRepository.findByQubeIdOrderByTimestampAsc(qubeId);
        }

        return logs.stream()
                .map(l -> new ScanLogResponseDTO(
                        l.getId(),
                        l.getScanJobId(),
                        l.getQubeId(),
                        l.getSource(),
                        l.getLogLevel(),
                        l.getEventType(),
                        l.getMessage(),
                        l.getTimestamp(),
                        l.getSequenceNum()
                ))
                .toList();
    }

    private ScanJob getAuthorizedScanJob(UUID jobId) {
        ScanJob scanJob = scanJobRepository.findById(jobId)
                .orElseThrow(() ->
                        new QubeNotFoundException("Scan job not found: " + jobId)
                );

        User currentUser = getCurrentUser();
        validateQubeMembership(scanJob.getQubeId(), currentUser.getId());
        return scanJob;
    }

    private void validateQubeMembership(UUID qubeId, UUID userId) {
        qubeMemberRepository
                .findByQubeIdAndUserIdAndActiveTrue(qubeId, userId)
                .orElseThrow(() ->
                        new AccessDeniedException("You are not an active member of this Qube")
                );
    }

    private ScanFindingResponseDTO mapToFindingDTO(ScanFinding f, String qubeName) {
        return new ScanFindingResponseDTO(
                f.getId(),
                f.getScanJob() != null ? f.getScanJob().getId() : null,
                f.getQubeId(),
                qubeName,
                f.getToolName(),
                f.getRuleId(),
                f.getTitle(),
                f.getDescription(),
                f.getSeverity(),
                f.getFilePath(),
                f.getLineStart(),
                f.getLineEnd(),
                f.getCve(),
                f.getPackageName(),
                f.getInstalledVersion(),
                f.getFixedVersion(),
                f.getFingerprint(),
                f.getMetadataJson(),
                f.getStatus(),
                f.getCreatedAt(),
                f.getCwe(),
                f.getCvssScore(),
                f.getRemediation()
        );
    }

    private ScanSummaryResponseDTO mapToSummaryDTO(ScanJob job, String qubeName) {
        return new ScanSummaryResponseDTO(
                job.getId(),
                job.getQubeId(),
                qubeName,
                job.getRepositoryId(),
                job.getCommitSha(),
                job.getScanType(),
                job.getTriggerType(),
                job.getStatus(),
                job.getAttempt(),
                job.getCriticalCount(),
                job.getHighCount(),
                job.getMediumCount(),
                job.getLowCount(),
                job.getTotalFindings(),
                job.getStartedAt(),
                job.getCompletedAt(),
                job.getErrorMessage(),
                job.getCreatedAt()
        );
    }

    private ScanDetailResponseDTO buildScanDetail(ScanJob scanJob) {
        List<ScanToolRunResponseDTO> toolRuns = getScanToolRuns(scanJob.getId());
        List<ScanFindingResponseDTO> findings = getScanFindings(scanJob.getId());

        return new ScanDetailResponseDTO(
                scanJob.getId(),
                scanJob.getQubeId(),
                scanJob.getRepositoryId(),
                scanJob.getCommitSha(),
                scanJob.getScanType(),
                scanJob.getTriggerType(),
                scanJob.getStatus(),
                scanJob.getAttempt(),
                scanJob.getCriticalCount(),
                scanJob.getHighCount(),
                scanJob.getMediumCount(),
                scanJob.getLowCount(),
                scanJob.getTotalFindings(),
                scanJob.getResultLocation(),
                scanJob.getStartedAt(),
                scanJob.getCompletedAt(),
                scanJob.getErrorMessage(),
                scanJob.getCreatedAt(),
                toolRuns,
                findings
        );
    }

    private User getCurrentUser() {
        Authentication authentication = SecurityContextHolder
                .getContext()
                .getAuthentication();

        if (authentication == null || !authentication.isAuthenticated()) {
            throw new SecurityException("User is not authenticated");
        }

        String principal = authentication.getName();

        return userRepository.findByUsername(principal)
                .orElseThrow(() ->
                        new QubeNotFoundException("Authenticated user not found: " + principal)
                );
    }
}

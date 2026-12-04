package net.jqube.server.services.remediation.impls;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.PostMergeVerificationJobDTO;
import net.jqube.server.dtos.remediation.RemediationRegressionDTO;
import net.jqube.server.enums.*;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.remediation.*;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.queues.message.ScanRequestedMessage;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.PostMergeVerificationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PostMergeVerificationServiceImpl implements PostMergeVerificationService {

    private final PostMergeVerificationJobRepository postMergeJobRepository;
    private final RemediationRegressionRepository regressionRepository;
    private final RemediationCandidateRepository candidateRepository;
    private final RemediationDeliveryRepository deliveryRepository;
    private final PullRequestRecordRepository pullRequestRecordRepository;
    private final ScanJobRepository scanJobRepository;
    private final ScanFindingRepository scanFindingRepository;
    private final RemediationAuditLogRepository auditLogRepository;
    private final OutboxEventRepository outboxEventRepository;
    private final QubeRepository qubeRepository;
    private final ObjectMapper objectMapper;

    @Override
    @Transactional
    public PostMergeVerificationJob initiatePostMergeVerification(PullRequestRecord prRecord, String mergeCommitSha, String mergedBy) {
        if (prRecord == null) {
            throw new IllegalArgumentException("PullRequestRecord must not be null");
        }
        if (mergeCommitSha == null || mergeCommitSha.isBlank()) {
            throw new IllegalArgumentException("mergeCommitSha must not be null or blank");
        }

        String normalizedMergeSha = mergeCommitSha.trim();
        log.info("Initiating post-merge verification: PR #{} ({}/{}), mergeCommitSha={}",
                prRecord.getPullRequestNumber(), prRecord.getRepositoryOwner(), prRecord.getRepositoryName(), normalizedMergeSha);

        // Update PullRequestRecord with merge commit and merged_by
        prRecord.setMergeCommitSha(normalizedMergeSha);
        if (mergedBy != null && !mergedBy.isBlank()) {
            prRecord.setMergedBy(mergedBy.trim());
        }
        pullRequestRecordRepository.save(prRecord);

        // Update Delivery commit SHA
        RemediationDelivery delivery = prRecord.getDelivery();
        if (delivery != null) {
            delivery.setCommitSha(normalizedMergeSha);
            deliveryRepository.save(delivery);
        }

        RemediationCandidate candidate = prRecord.getCandidate();
        if (candidate == null) {
            throw new IllegalStateException("Candidate not found for PR record: " + prRecord.getId());
        }

        // Idempotency: check if job already exists for this candidate and merge commit
        Optional<PostMergeVerificationJob> existingJob = postMergeJobRepository
                .findByCandidateIdAndMergeCommitSha(candidate.getId(), normalizedMergeSha);
        if (existingJob.isPresent()) {
            log.info("Post-merge verification job already exists for candidateId={}, mergeCommitSha={}. Returning existing job: id={}",
                    candidate.getId(), normalizedMergeSha, existingJob.get().getId());
            return existingJob.get();
        }

        // Transition candidate to MERGED_PENDING_VERIFICATION
        candidate.setStatus(RemediationStatus.MERGED_PENDING_VERIFICATION);
        candidate.setUpdatedAt(Instant.now());
        candidateRepository.save(candidate);

        // Locate baseline scan (the scan that discovered the vulnerability)
        ScanJob baselineScan = null;
        if (candidate.getFinding() != null && candidate.getFinding().getScanJob() != null) {
            baselineScan = candidate.getFinding().getScanJob();
        }

        Qube qube = qubeRepository.findById(candidate.getQubeId())
                .orElseThrow(() -> new net.jqube.server.exceptions.qube.QubeNotFoundException("Qube not found: " + candidate.getQubeId()));

        // Create genuine ScanJob for the exact merge commit
        ScanJob postMergeScanJob = ScanJob.builder()
                .qubeId(qube.getId())
                .repositoryId(qube.getGithubRepositoryId())
                .commitSha(normalizedMergeSha)
                .scanType(ScanType.ALL)
                .triggerType(TriggerType.POST_MERGE_VERIFICATION)
                .status(ScanStatus.QUEUED)
                .attempt(0)
                .build();
        postMergeScanJob = scanJobRepository.save(postMergeScanJob);

        // Create PostMergeVerificationJob
        PostMergeVerificationJob postMergeJob = PostMergeVerificationJob.builder()
                .candidate(candidate)
                .delivery(delivery)
                .prRecord(prRecord)
                .qube(qube)
                .scanJob(postMergeScanJob)
                .baselineScan(baselineScan)
                .mergeCommitSha(normalizedMergeSha)
                .baseCommitSha(prRecord.getBaseSha())
                .status(PostMergeJobStatus.SCAN_QUEUED)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        postMergeJob = postMergeJobRepository.save(postMergeJob);

        // Publish ScanRequestedMessage via OutboxEvent to RabbitMQ
        ScanRequestedMessage message = new ScanRequestedMessage(
                UUID.randomUUID(),
                postMergeScanJob.getId(),
                qube.getId(),
                qube.getGithubRepositoryId(),
                qube.getCloneUrl(),
                qube.getTargetBranch(),
                normalizedMergeSha,
                ScanType.ALL,
                TriggerType.POST_MERGE_VERIFICATION,
                Instant.now()
        );

        try {
            String payload = objectMapper.writeValueAsString(message);
            OutboxEvent outboxEvent = OutboxEvent.builder()
                    .aggregateType("ScanJob")
                    .aggregateId(postMergeScanJob.getId())
                    .eventType("ScanRequested")
                    .payload(payload)
                    .status(OutboxStatus.PENDING)
                    .attempts(0)
                    .maxAttempts(5)
                    .nextAttemptAt(Instant.now())
                    .build();
            outboxEventRepository.save(outboxEvent);
            log.info("Queued outbox event for post-merge scan: scanJobId={}, postMergeJobId={}",
                    postMergeScanJob.getId(), postMergeJob.getId());
        } catch (Exception e) {
            log.error("Failed to serialize scan request for post-merge scanJobId={}", postMergeScanJob.getId(), e);
            throw new RuntimeException("Failed to publish post-merge scan request", e);
        }

        // Transition candidate to POST_MERGE_VERIFYING
        candidate.setStatus(RemediationStatus.POST_MERGE_VERIFYING);
        candidateRepository.save(candidate);

        // Audit Trail
        auditLogRepository.save(RemediationAuditLog.builder()
                .candidate(candidate)
                .action("POST_MERGE_VERIFICATION_QUEUED")
                .decision("POST_MERGE_VERIFYING")
                .actorUsername(mergedBy != null ? mergedBy : "github-webhook")
                .message(String.format("PR #%d merged. Post-merge verification scan queued for exact commit %s (jobId=%s)",
                        prRecord.getPullRequestNumber(), normalizedMergeSha.substring(0, Math.min(8, normalizedMergeSha.length())), postMergeScanJob.getId()))
                .detailsJson(String.format("{\"mergeCommitSha\":\"%s\",\"scanJobId\":\"%s\",\"postMergeJobId\":\"%s\"}",
                        normalizedMergeSha, postMergeScanJob.getId(), postMergeJob.getId()))
                .createdAt(Instant.now())
                .build());

        return postMergeJob;
    }

    @Override
    @Transactional
    public void evaluatePostMergeScan(ScanJob postMergeScanJob) {
        if (postMergeScanJob == null) return;

        Optional<PostMergeVerificationJob> jobOpt = postMergeJobRepository.findByScanJobId(postMergeScanJob.getId());
        if (jobOpt.isEmpty()) {
            return;
        }

        PostMergeVerificationJob job = jobOpt.get();
        RemediationCandidate candidate = job.getCandidate();
        log.info("Evaluating post-merge scan report: scanJobId={}, postMergeJobId={}, candidateId={}, status={}",
                postMergeScanJob.getId(), job.getId(), candidate.getId(), postMergeScanJob.getStatus());

        if (postMergeScanJob.getStatus() == ScanStatus.FAILED) {
            job.setStatus(PostMergeJobStatus.FAILED);
            job.setOutcome(PostMergeOutcome.VERIFICATION_FAILED);
            job.setFailureReason(postMergeScanJob.getErrorMessage() != null ? postMergeScanJob.getErrorMessage() : "Scanner execution failed");
            job.setUpdatedAt(Instant.now());
            postMergeJobRepository.save(job);

            candidate.setStatus(RemediationStatus.POST_MERGE_VERIFICATION_FAILED);
            candidate.setUpdatedAt(Instant.now());
            candidateRepository.save(candidate);

            auditLogRepository.save(RemediationAuditLog.builder()
                    .candidate(candidate)
                    .action("POST_MERGE_VERIFICATION_FAILED")
                    .decision("VERIFICATION_FAILED")
                    .message("Post-merge repository scan failed: " + job.getFailureReason())
                    .detailsJson(String.format("{\"scanJobId\":\"%s\",\"mergeCommitSha\":\"%s\"}",
                            postMergeScanJob.getId(), job.getMergeCommitSha()))
                    .createdAt(Instant.now())
                    .build());
            return;
        }

        // Post-merge scan succeeded: Perform Baseline Comparison!
        ScanFinding targetFinding = candidate.getFinding();
        List<ScanFinding> baselineFindings = (job.getBaselineScan() != null)
                ? scanFindingRepository.findByScanJobId(job.getBaselineScan().getId())
                : Collections.emptyList();

        List<ScanFinding> postMergeFindings = scanFindingRepository.findByScanJobId(postMergeScanJob.getId());

        // 1. Check whether target finding is still present in post-merge scan
        boolean targetFound = false;
        if (targetFinding != null) {
            targetFound = postMergeFindings.stream().anyMatch(f -> isSameFinding(targetFinding, f));
        }

        Map<String, Object> comparisonSummary = new HashMap<>();
        comparisonSummary.put("baselineFindingCount", baselineFindings.size());
        comparisonSummary.put("postMergeFindingCount", postMergeFindings.size());
        comparisonSummary.put("targetFindingId", targetFinding != null ? targetFinding.getId().toString() : null);
        comparisonSummary.put("targetFindingRuleId", targetFinding != null ? targetFinding.getRuleId() : null);
        comparisonSummary.put("targetFindingFilePath", targetFinding != null ? targetFinding.getFilePath() : null);

        if (targetFound) {
            // Target finding is still present -> Unresolved
            job.setStatus(PostMergeJobStatus.COMPLETED);
            job.setOutcome(PostMergeOutcome.UNRESOLVED);
            job.setFailureReason("Target vulnerability remains detectable in merge commit " + job.getMergeCommitSha());
            job.setUpdatedAt(Instant.now());

            comparisonSummary.put("verdict", "UNRESOLVED");
            comparisonSummary.put("message", "Target vulnerability was not eliminated by remediation pull request.");
            writeSummaryJson(job, comparisonSummary);
            postMergeJobRepository.save(job);

            candidate.setStatus(RemediationStatus.UNRESOLVED_AFTER_MERGE);
            candidate.setUpdatedAt(Instant.now());
            candidateRepository.save(candidate);

            auditLogRepository.save(RemediationAuditLog.builder()
                    .candidate(candidate)
                    .action("POST_MERGE_UNRESOLVED")
                    .decision("UNRESOLVED_AFTER_MERGE")
                    .message(String.format("Remediation verification failed: target vulnerability %s in %s remains unresolved after merge.",
                            targetFinding != null ? targetFinding.getRuleId() : "unknown",
                            targetFinding != null ? targetFinding.getFilePath() : "unknown"))
                    .detailsJson(String.format("{\"mergeCommitSha\":\"%s\",\"scanJobId\":\"%s\"}",
                            job.getMergeCommitSha(), postMergeScanJob.getId()))
                    .createdAt(Instant.now())
                    .build());
            return;
        }

        // Target finding was removed! Now check for regressions:
        List<ScanFinding> regressions = new ArrayList<>();
        for (ScanFinding pmFinding : postMergeFindings) {
            boolean existedInBaseline = baselineFindings.stream().anyMatch(b -> isSameFinding(b, pmFinding));
            if (!existedInBaseline) {
                regressions.add(pmFinding);
            }
        }

        comparisonSummary.put("newFindingsCount", regressions.size());

        if (!regressions.isEmpty()) {
            // Regressions detected!
            for (ScanFinding r : regressions) {
                RemediationRegression regressionRecord = RemediationRegression.builder()
                        .candidate(candidate)
                        .postMergeJob(job)
                        .finding(r)
                        .ruleId(r.getRuleId())
                        .filePath(r.getFilePath() != null ? r.getFilePath() : "unknown")
                        .severity(r.getSeverity() != null ? r.getSeverity().name() : "MEDIUM")
                        .title(r.getTitle())
                        .description(r.getDescription())
                        .mergeCommitSha(job.getMergeCommitSha())
                        .createdAt(Instant.now())
                        .build();
                regressionRepository.save(regressionRecord);
            }

            job.setStatus(PostMergeJobStatus.COMPLETED);
            job.setOutcome(PostMergeOutcome.REGRESSION_DETECTED);
            job.setFailureReason(String.format("Remediation introduced %d new security regression(s)", regressions.size()));
            job.setUpdatedAt(Instant.now());

            comparisonSummary.put("verdict", "REGRESSION_DETECTED");
            comparisonSummary.put("regressionsCount", regressions.size());
            writeSummaryJson(job, comparisonSummary);
            postMergeJobRepository.save(job);

            candidate.setStatus(RemediationStatus.REGRESSION_DETECTED);
            candidate.setUpdatedAt(Instant.now());
            candidateRepository.save(candidate);

            auditLogRepository.save(RemediationAuditLog.builder()
                    .candidate(candidate)
                    .action("POST_MERGE_REGRESSION_DETECTED")
                    .decision("REGRESSION_DETECTED")
                    .message(String.format("Remediation introduced %d new security vulnerability regression(s).", regressions.size()))
                    .detailsJson(String.format("{\"mergeCommitSha\":\"%s\",\"regressionsCount\":%d}",
                            job.getMergeCommitSha(), regressions.size()))
                    .createdAt(Instant.now())
                    .build());
        } else {
            // Target finding removed, 0 regressions -> RESOLVED!
            if (targetFinding != null) {
                targetFinding.setStatus(FindingStatus.RESOLVED);
                scanFindingRepository.save(targetFinding);
                job.setResolvedFinding(targetFinding);
            }

            job.setStatus(PostMergeJobStatus.COMPLETED);
            job.setOutcome(PostMergeOutcome.RESOLVED);
            job.setFailureReason(null);
            job.setUpdatedAt(Instant.now());

            comparisonSummary.put("verdict", "RESOLVED");
            comparisonSummary.put("regressionsCount", 0);
            comparisonSummary.put("message", "Target vulnerability successfully eliminated with 0 regressions.");
            writeSummaryJson(job, comparisonSummary);
            postMergeJobRepository.save(job);

            candidate.setStatus(RemediationStatus.RESOLVED);
            candidate.setUpdatedAt(Instant.now());
            candidateRepository.save(candidate);

            auditLogRepository.save(RemediationAuditLog.builder()
                    .candidate(candidate)
                    .action("REMEDIATION_RESOLVED")
                    .decision("RESOLVED")
                    .message(String.format("Remediation verified: vulnerability %s in %s successfully resolved with 0 regressions in commit %s.",
                            targetFinding != null ? targetFinding.getRuleId() : "unknown",
                            targetFinding != null ? targetFinding.getFilePath() : "unknown",
                            job.getMergeCommitSha().substring(0, Math.min(8, job.getMergeCommitSha().length()))))
                    .detailsJson(String.format("{\"mergeCommitSha\":\"%s\",\"scanJobId\":\"%s\",\"resolvedFindingId\":\"%s\"}",
                            job.getMergeCommitSha(), postMergeScanJob.getId(), targetFinding != null ? targetFinding.getId() : "null"))
                    .createdAt(Instant.now())
                    .build());
        }
    }

    private boolean isSameFinding(ScanFinding a, ScanFinding b) {
        if (a == null || b == null) return false;
        if (a.getFingerprint() != null && !a.getFingerprint().isBlank()
                && a.getFingerprint().equals(b.getFingerprint())) {
            return true;
        }
        return Objects.equals(a.getRuleId(), b.getRuleId())
                && Objects.equals(a.getFilePath(), b.getFilePath());
    }

    private void writeSummaryJson(PostMergeVerificationJob job, Map<String, Object> summary) {
        try {
            job.setComparisonSummaryJson(objectMapper.writeValueAsString(summary));
        } catch (Exception e) {
            log.warn("Failed to serialize comparison summary: {}", e.getMessage());
            job.setComparisonSummaryJson("{}");
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<PostMergeVerificationJobDTO> getJobForCandidate(UUID candidateId) {
        if (candidateId == null) return Optional.empty();
        List<PostMergeVerificationJob> jobs = postMergeJobRepository.findAllForCandidate(candidateId);
        if (jobs.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(toDTO(jobs.get(0)));
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationRegressionDTO> getRegressionsForCandidate(UUID candidateId) {
        if (candidateId == null) return Collections.emptyList();
        return regressionRepository.findByCandidateId(candidateId).stream()
                .map(this::toRegressionDTO)
                .collect(Collectors.toList());
    }

    private PostMergeVerificationJobDTO toDTO(PostMergeVerificationJob j) {
        return PostMergeVerificationJobDTO.builder()
                .id(j.getId())
                .candidateId(j.getCandidate().getId())
                .deliveryId(j.getDelivery().getId())
                .prRecordId(j.getPrRecord().getId())
                .qubeId(j.getQube().getId())
                .scanJobId(j.getScanJob() != null ? j.getScanJob().getId() : null)
                .baselineScanId(j.getBaselineScan() != null ? j.getBaselineScan().getId() : null)
                .mergeCommitSha(j.getMergeCommitSha())
                .baseCommitSha(j.getBaseCommitSha())
                .status(j.getStatus())
                .outcome(j.getOutcome())
                .comparisonSummaryJson(j.getComparisonSummaryJson())
                .resolvedFindingId(j.getResolvedFinding() != null ? j.getResolvedFinding().getId() : null)
                .failureReason(j.getFailureReason())
                .createdAt(j.getCreatedAt())
                .updatedAt(j.getUpdatedAt())
                .build();
    }

    private RemediationRegressionDTO toRegressionDTO(RemediationRegression r) {
        return RemediationRegressionDTO.builder()
                .id(r.getId())
                .candidateId(r.getCandidate().getId())
                .postMergeJobId(r.getPostMergeJob().getId())
                .findingId(r.getFinding() != null ? r.getFinding().getId() : null)
                .ruleId(r.getRuleId())
                .filePath(r.getFilePath())
                .severity(r.getSeverity())
                .title(r.getTitle())
                .description(r.getDescription())
                .mergeCommitSha(r.getMergeCommitSha())
                .createdAt(r.getCreatedAt())
                .build();
    }
}

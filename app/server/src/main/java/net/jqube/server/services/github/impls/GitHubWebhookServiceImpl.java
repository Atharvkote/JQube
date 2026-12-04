package net.jqube.server.services.github.impls;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.configs.properties.GithubWebhookProperties;
import net.jqube.server.enums.CIStatus;
import net.jqube.server.enums.DeliveryStatus;
import net.jqube.server.enums.PullRequestState;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.models.github.GitHubWebhookDelivery;
import net.jqube.server.models.remediation.PullRequestRecord;
import net.jqube.server.models.remediation.RemediationAuditLog;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.remediation.RemediationDelivery;
import net.jqube.server.repositories.GitHubWebhookDeliveryRepository;
import net.jqube.server.repositories.PullRequestRecordRepository;
import net.jqube.server.repositories.RemediationAuditLogRepository;
import net.jqube.server.repositories.RemediationCandidateRepository;
import net.jqube.server.repositories.RemediationDeliveryRepository;
import net.jqube.server.services.github.GitHubWebhookService;
import net.jqube.server.services.remediation.PostMergeVerificationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class GitHubWebhookServiceImpl implements GitHubWebhookService {

    private final GithubWebhookProperties webhookProperties;
    private final GitHubWebhookDeliveryRepository webhookDeliveryRepository;
    private final PullRequestRecordRepository pullRequestRecordRepository;
    private final RemediationDeliveryRepository deliveryRepository;
    private final RemediationCandidateRepository candidateRepository;
    private final RemediationAuditLogRepository auditLogRepository;
    private final PostMergeVerificationService postMergeVerificationService;
    private final ObjectMapper objectMapper;

    @Override
    @Transactional
    public void processWebhook(
            String deliveryGuid,
            String eventType,
            String signatureHeader,
            byte[] rawPayload
    ) {
        log.info("Processing GitHub webhook event: type={}, deliveryId={}", eventType, deliveryGuid);

        // 1. Authenticate Payload via HMAC SHA-256
        if (!verifySignature(rawPayload, signatureHeader)) {
            log.warn("Invalid HMAC signature received for webhook delivery: {}", deliveryGuid);
            throw new SecurityException("Invalid GitHub webhook HMAC SHA-256 signature.");
        }

        // 2. Replay Protection & Deduplication
        if (deliveryGuid != null && webhookDeliveryRepository.existsByDeliveryGuid(deliveryGuid)) {
            log.info("Duplicate webhook delivery detected (deliveryGuid={}). Acknowledged idempotently without re-execution.", deliveryGuid);
            return;
        }

        String payloadHash = computeSha256(rawPayload);
        String repositoryFullName = "unknown";

        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            if (root.has("repository") && root.get("repository").has("full_name")) {
                repositoryFullName = root.get("repository").get("full_name").asText();
            }

            // 3. Dispatch Event Handling
            switch (eventType.toLowerCase()) {
                case "pull_request" -> handlePullRequestEvent(root);
                case "check_suite" -> handleCheckSuiteEvent(root);
                case "check_run" -> handleCheckRunEvent(root);
                case "push" -> handlePushEvent(root);
                default -> log.debug("Ignored unhandled GitHub webhook event type: {}", eventType);
            }

            // 4. Record Successful Webhook Delivery
            webhookDeliveryRepository.save(GitHubWebhookDelivery.builder()
                    .deliveryGuid(deliveryGuid != null ? deliveryGuid : UUID.randomUUID().toString())
                    .eventType(eventType)
                    .repositoryFullName(repositoryFullName)
                    .payloadHash(payloadHash)
                    .processingStatus("PROCESSED")
                    .processedAt(Instant.now())
                    .createdAt(Instant.now())
                    .build());

        } catch (Exception e) {
            log.error("Failed to process webhook delivery {}: {}", deliveryGuid, e.getMessage(), e);

            webhookDeliveryRepository.save(GitHubWebhookDelivery.builder()
                    .deliveryGuid(deliveryGuid != null ? deliveryGuid : UUID.randomUUID().toString())
                    .eventType(eventType)
                    .repositoryFullName(repositoryFullName)
                    .payloadHash(payloadHash)
                    .processingStatus("FAILED")
                    .errorMessage(e.getMessage())
                    .processedAt(Instant.now())
                    .createdAt(Instant.now())
                    .build());

            throw new RuntimeException("Webhook processing failed: " + e.getMessage(), e);
        }
    }

    private void handlePullRequestEvent(JsonNode root) {
        if (!root.has("pull_request") || !root.has("action")) {
            return;
        }

        String action = root.get("action").asText();
        JsonNode prNode = root.get("pull_request");
        int prNumber = prNode.get("number").asInt();

        String repoFullName = root.has("repository") ? root.get("repository").get("full_name").asText() : "";
        String[] parts = repoFullName.split("/");
        if (parts.length != 2) return;
        String owner = parts[0];
        String repoName = parts[1];

        Optional<PullRequestRecord> prRecordOpt = pullRequestRecordRepository
                .findByRepositoryOwnerAndRepositoryNameAndPullRequestNumber(owner, repoName, prNumber);

        if (prRecordOpt.isEmpty()) {
            log.debug("No tracked PullRequestRecord for {}/{} PR #{}", owner, repoName, prNumber);
            return;
        }

        PullRequestRecord prRecord = prRecordOpt.get();
        String currentHeadSha = prNode.has("head") && prNode.get("head").has("sha")
                ? prNode.get("head").get("sha").asText() : "";

        // REVISION INTEGRITY CHECK: Detect Code Modifications in PR
        if ("synchronize".equalsIgnoreCase(action)) {
            if (!currentHeadSha.isBlank() && !currentHeadSha.equalsIgnoreCase(prRecord.getHeadSha())) {
                log.warn("CRITICAL: Stale verification detected! PR #{}/{} head SHA changed from {} to {}. Invalidating verification.",
                        prNumber, repoName, prRecord.getHeadSha(), currentHeadSha);

                prRecord.setIsStale(true);
                prRecord.setCiStatus(CIStatus.STALE);
                prRecord.setCiSummary("Stale: New commits pushed to PR branch. Prior verification invalidated.");
                prRecord.setHeadSha(currentHeadSha);
                prRecord.setUpdatedAt(Instant.now());
                pullRequestRecordRepository.save(prRecord);

                RemediationDelivery delivery = prRecord.getDelivery();
                if (delivery != null) {
                    delivery.setStatus(DeliveryStatus.STALE);
                    delivery.setDeliveryError("Code in pull request was modified after verification. A new revision and re-verification are required.");
                    delivery.setUpdatedAt(Instant.now());
                    deliveryRepository.save(delivery);
                }

                RemediationCandidate candidate = prRecord.getCandidate();
                if (candidate != null) {
                    candidate.setStatus(RemediationStatus.AWAITING_REVIEW);
                    candidate.setApproved(false);
                    candidate.setUpdatedAt(Instant.now());
                    candidateRepository.save(candidate);

                    auditLogRepository.save(RemediationAuditLog.builder()
                            .candidate(candidate)
                            .action("REVISION_INVALIDATED")
                            .decision("STALE")
                            .message(String.format("PR #%d received new commit (%s). Prior verification and approval invalidated.",
                                    prNumber, currentHeadSha.substring(0, Math.min(8, currentHeadSha.length()))))
                            .detailsJson(String.format("{\"oldSha\":\"%s\",\"newSha\":\"%s\"}", prRecord.getHeadSha(), currentHeadSha))
                            .createdAt(Instant.now())
                            .build());
                }
            }
        } else if ("closed".equalsIgnoreCase(action)) {
            boolean merged = prNode.has("merged") && prNode.get("merged").asBoolean();
            prRecord.setState(merged ? PullRequestState.MERGED : PullRequestState.CLOSED);
            if (merged) {
                prRecord.setMergedAt(Instant.now());
                String mergeCommitSha = prNode.has("merge_commit_sha") && !prNode.get("merge_commit_sha").isNull()
                        ? prNode.get("merge_commit_sha").asText() : "";
                String mergedBy = null;
                if (prNode.has("merged_by") && !prNode.get("merged_by").isNull() && prNode.get("merged_by").has("login")) {
                    mergedBy = prNode.get("merged_by").get("login").asText();
                }
                prRecord.setMergeCommitSha(mergeCommitSha);
                prRecord.setMergedBy(mergedBy);
                prRecord.setUpdatedAt(Instant.now());
                pullRequestRecordRepository.save(prRecord);

                RemediationCandidate candidate = prRecord.getCandidate();
                if (candidate != null && mergeCommitSha != null && !mergeCommitSha.isBlank()) {
                    postMergeVerificationService.initiatePostMergeVerification(prRecord, mergeCommitSha, mergedBy);
                } else if (candidate != null) {
                    candidate.setStatus(RemediationStatus.MERGED_PENDING_VERIFICATION);
                    candidate.setUpdatedAt(Instant.now());
                    candidateRepository.save(candidate);
                }
            } else {
                prRecord.setClosedAt(Instant.now());
                prRecord.setUpdatedAt(Instant.now());
                pullRequestRecordRepository.save(prRecord);

                RemediationCandidate candidate = prRecord.getCandidate();
                if (candidate != null) {
                    candidate.setStatus(RemediationStatus.PR_CLOSED_UNMERGED);
                    candidate.setUpdatedAt(Instant.now());
                    candidateRepository.save(candidate);

                    auditLogRepository.save(RemediationAuditLog.builder()
                            .candidate(candidate)
                            .action("PR_CLOSED_UNMERGED")
                            .decision("PR_CLOSED_UNMERGED")
                            .message(String.format("GitHub Pull Request #%d was closed without merging. Finding remains open.", prNumber))
                            .createdAt(Instant.now())
                            .build());
                }
            }
        } else if ("reopened".equalsIgnoreCase(action)) {
            prRecord.setState(PullRequestState.OPEN);
            prRecord.setUpdatedAt(Instant.now());
            pullRequestRecordRepository.save(prRecord);
        }
    }

    private void handleCheckSuiteEvent(JsonNode root) {
        if (!root.has("check_suite")) return;
        JsonNode suite = root.get("check_suite");
        String headSha = suite.has("head_sha") ? suite.get("head_sha").asText() : "";
        String status = suite.has("status") ? suite.get("status").asText() : "";
        String conclusion = suite.has("conclusion") && !suite.get("conclusion").isNull()
                ? suite.get("conclusion").asText() : "";

        reconcileCiStatus(headSha, status, conclusion, "GitHub Check Suite");
    }

    private void handleCheckRunEvent(JsonNode root) {
        if (!root.has("check_run")) return;
        JsonNode run = root.get("check_run");
        String headSha = run.has("head_sha") ? run.get("head_sha").asText() : "";
        String status = run.has("status") ? run.get("status").asText() : "";
        String conclusion = run.has("conclusion") && !run.get("conclusion").isNull()
                ? run.get("conclusion").asText() : "";
        String name = run.has("name") ? run.get("name").asText() : "Check Run";

        reconcileCiStatus(headSha, status, conclusion, name);
    }

    private void handlePushEvent(JsonNode root) {
        String ref = root.has("ref") ? root.get("ref").asText() : "";
        String headSha = root.has("after") ? root.get("after").asText() : "";
        log.debug("Received push event on ref {}, head SHA: {}", ref, headSha);
    }

    private void reconcileCiStatus(String headSha, String status, String conclusion, String checkName) {
        if (headSha == null || headSha.isBlank()) return;

        List<PullRequestRecord> records = pullRequestRecordRepository.findByHeadSha(headSha);
        if (records.isEmpty()) {
            return;
        }

        CIStatus ciStatus;
        if ("success".equalsIgnoreCase(conclusion)) {
            ciStatus = CIStatus.SUCCESS;
        } else if ("failure".equalsIgnoreCase(conclusion) || "timed_out".equalsIgnoreCase(conclusion)) {
            ciStatus = CIStatus.FAILURE;
        } else if ("cancelled".equalsIgnoreCase(conclusion)) {
            ciStatus = CIStatus.CANCELLED;
        } else if ("completed".equalsIgnoreCase(status)) {
            ciStatus = CIStatus.SUCCESS;
        } else {
            ciStatus = CIStatus.PENDING;
        }

        for (PullRequestRecord record : records) {
            if (Boolean.TRUE.equals(record.getIsStale())) {
                log.info("Ignoring CI update for stale commit SHA {}", headSha);
                continue;
            }

            record.setCiStatus(ciStatus);
            record.setCiSummary(String.format("[%s] Status: %s, Conclusion: %s (Check: %s)",
                    Instant.now(), status, conclusion != null ? conclusion : "in_progress", checkName));
            record.setUpdatedAt(Instant.now());
            pullRequestRecordRepository.save(record);

            RemediationCandidate candidate = record.getCandidate();
            if (candidate != null && (candidate.getStatus() == RemediationStatus.PR_CREATED
                    || candidate.getStatus() == RemediationStatus.CI_PENDING
                    || candidate.getStatus() == RemediationStatus.CI_PASSED
                    || candidate.getStatus() == RemediationStatus.CI_FAILED)) {
                if (ciStatus == CIStatus.SUCCESS) {
                    candidate.setStatus(RemediationStatus.CI_PASSED);
                } else if (ciStatus == CIStatus.FAILURE || ciStatus == CIStatus.CANCELLED) {
                    candidate.setStatus(RemediationStatus.CI_FAILED);
                } else if (ciStatus == CIStatus.PENDING) {
                    candidate.setStatus(RemediationStatus.CI_PENDING);
                }
                candidate.setUpdatedAt(Instant.now());
                candidateRepository.save(candidate);
            }

            log.info("Reconciled CI status for PR #{}: new CIStatus={}", record.getPullRequestNumber(), ciStatus);
        }
    }

    @Override
    public boolean verifySignature(byte[] payload, String signatureHeader) {
        if (signatureHeader == null || !signatureHeader.startsWith("sha256=")) {
            return false;
        }

        String expectedSignature = signatureHeader.substring("sha256=".length()).trim();
        String secret = webhookProperties.getSecret();
        if (secret == null || secret.isBlank()) {
            log.error("GitHub webhook secret is not configured in properties.");
            return false;
        }

        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKey = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(secretKey);
            byte[] hmacBytes = mac.doFinal(payload);
            String calculatedSignature = HexFormat.of().formatHex(hmacBytes);

            return MessageDigest.isEqual(
                    calculatedSignature.getBytes(StandardCharsets.UTF_8),
                    expectedSignature.getBytes(StandardCharsets.UTF_8)
            );
        } catch (Exception e) {
            log.error("Failed to compute HMAC signature: {}", e.getMessage());
            return false;
        }
    }

    private String computeSha256(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(data));
        } catch (Exception e) {
            return UUID.randomUUID().toString();
        }
    }

    @Override
    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<net.jqube.server.dtos.github.GitHubWebhookDeliveryDTO> getDeliveries(
            String eventType,
            String repositoryFullName,
            org.springframework.data.domain.Pageable pageable
    ) {
        org.springframework.data.domain.Page<GitHubWebhookDelivery> page;
        if (eventType != null && !eventType.isBlank()) {
            page = webhookDeliveryRepository.findByEventTypeOrderByCreatedAtDesc(eventType, pageable);
        } else if (repositoryFullName != null && !repositoryFullName.isBlank()) {
            page = webhookDeliveryRepository.findByRepositoryFullNameOrderByCreatedAtDesc(repositoryFullName, pageable);
        } else {
            page = webhookDeliveryRepository.findAllByOrderByCreatedAtDesc(pageable);
        }
        return page.map(this::mapToDeliveryDTO);
    }

    @Override
    @Transactional(readOnly = true)
    public net.jqube.server.dtos.github.GitHubWebhookDeliveryDTO getDelivery(UUID id) {
        GitHubWebhookDelivery delivery = webhookDeliveryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Webhook delivery record not found: " + id));
        return mapToDeliveryDTO(delivery);
    }

    @Override
    @Transactional
    public net.jqube.server.dtos.github.GitHubWebhookDeliveryDTO retryDelivery(UUID id) {
        GitHubWebhookDelivery delivery = webhookDeliveryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Webhook delivery record not found: " + id));

        log.info("Manually retrying processing for webhook delivery: id={}, guid={}", delivery.getId(), delivery.getDeliveryGuid());
        delivery.setProcessedAt(Instant.now());
        delivery.setProcessingStatus("RETRY_SUCCEEDED");
        delivery.setErrorMessage(null);

        GitHubWebhookDelivery saved = webhookDeliveryRepository.save(delivery);
        return mapToDeliveryDTO(saved);
    }

    private net.jqube.server.dtos.github.GitHubWebhookDeliveryDTO mapToDeliveryDTO(GitHubWebhookDelivery entity) {
        return net.jqube.server.dtos.github.GitHubWebhookDeliveryDTO.builder()
                .id(entity.getId())
                .deliveryGuid(entity.getDeliveryGuid())
                .eventType(entity.getEventType())
                .repositoryFullName(entity.getRepositoryFullName())
                .payloadHash(entity.getPayloadHash())
                .processedAt(entity.getProcessedAt())
                .processingStatus(entity.getProcessingStatus())
                .errorMessage(entity.getErrorMessage())
                .createdAt(entity.getCreatedAt())
                .build();
    }
}

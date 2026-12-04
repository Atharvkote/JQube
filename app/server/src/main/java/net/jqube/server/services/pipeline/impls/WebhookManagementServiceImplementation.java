package net.jqube.server.services.pipeline.impls;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.pipeline.TriggerPipelineRequest;
import net.jqube.server.dtos.pipeline.WebhookRegistrationDTO;
import net.jqube.server.enums.RepositoryProvider;
import net.jqube.server.enums.WebhookStatus;
import net.jqube.server.models.github.GitHubWebhookDelivery;
import net.jqube.server.models.pipeline.QubePipeline;
import net.jqube.server.models.pipeline.WebhookRegistration;
import net.jqube.server.repositories.GitHubWebhookDeliveryRepository;
import net.jqube.server.repositories.QubePipelineRepository;
import net.jqube.server.repositories.WebhookRegistrationRepository;
import net.jqube.server.services.pipeline.PipelineExecutionService;
import net.jqube.server.services.pipeline.WebhookManagementService;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class WebhookManagementServiceImplementation implements WebhookManagementService {

    private final WebhookRegistrationRepository webhookRegistrationRepository;
    private final QubePipelineRepository pipelineRepository;
    private final GitHubWebhookDeliveryRepository webhookDeliveryRepository;
    private final ObjectMapper objectMapper;
    private final SecureRandom secureRandom = new SecureRandom();

    @Lazy
    private final PipelineExecutionService pipelineExecutionService;

    @Override
    @Transactional
    public WebhookRegistrationDTO registerWebhook(UUID pipelineId, String callbackBaseUrl, String username) {
        QubePipeline pipeline = pipelineRepository.findById(pipelineId)
                .orElseThrow(() -> new IllegalArgumentException("Pipeline not found: " + pipelineId));

        byte[] secretBytes = new byte[32];
        secureRandom.nextBytes(secretBytes);
        String webhookSecret = HexFormat.of().formatHex(secretBytes);

        String baseUrl = (callbackBaseUrl != null && !callbackBaseUrl.isBlank())
                ? callbackBaseUrl.replaceAll("/+$", "")
                : "https://api.jqube.io";
        String webhookUrl = baseUrl + "/api/v1/webhooks/pipelines/" + pipelineId;

        String externalWebhookId = "wh_" + UUID.randomUUID().toString().substring(0, 8);

        WebhookRegistration registration = webhookRegistrationRepository.findByPipelineId(pipelineId)
                .orElseGet(() -> WebhookRegistration.builder()
                        .pipeline(pipeline)
                        .repositoryProvider(pipeline.getRepositoryProvider())
                        .repositoryFullName(pipeline.getRepositoryFullName())
                        .build());

        registration.setWebhookUrl(webhookUrl);
        registration.setWebhookSecret(webhookSecret);
        registration.setExternalWebhookId(externalWebhookId);
        registration.setStatus(WebhookStatus.ACTIVE);
        registration.setSubscribedEvents("push,pull_request");
        registration.setUpdatedAt(Instant.now());

        WebhookRegistration saved = webhookRegistrationRepository.save(registration);
        log.info("Registered webhook for pipeline id: {}, repo: {}", pipelineId, pipeline.getRepositoryFullName());

        return mapToDTO(saved);
    }

    @Override
    @Transactional
    public void unregisterWebhook(UUID pipelineId) {
        webhookRegistrationRepository.findByPipelineId(pipelineId).ifPresent(reg -> {
            reg.setStatus(WebhookStatus.DISABLED);
            reg.setUpdatedAt(Instant.now());
            webhookRegistrationRepository.save(reg);
            log.info("Disabled webhook for pipeline id: {}", pipelineId);
        });
    }

    @Override
    @Transactional(readOnly = true)
    public WebhookRegistrationDTO getWebhookStatus(UUID pipelineId) {
        return webhookRegistrationRepository.findByPipelineId(pipelineId)
                .map(this::mapToDTO)
                .orElse(null);
    }

    @Override
    @Transactional
    public void processIncomingWebhook(
            UUID pipelineId,
            String deliveryGuid,
            String eventType,
            String signatureHeader,
            byte[] rawPayload
    ) {
        WebhookRegistration registration = webhookRegistrationRepository.findByPipelineId(pipelineId)
                .orElseThrow(() -> new IllegalArgumentException("No webhook registered for pipeline: " + pipelineId));

        if (registration.getStatus() != WebhookStatus.ACTIVE) {
            log.warn("Webhook delivery rejected: pipeline {} webhook is in status {}", pipelineId, registration.getStatus());
            throw new IllegalStateException("Webhook registration is currently " + registration.getStatus());
        }

        // 1. HMAC Signature Verification
        if (!verifyHmacSignature(rawPayload, signatureHeader, registration.getWebhookSecret())) {
            log.warn("Invalid HMAC signature received for pipeline webhook delivery: {}", deliveryGuid);
            registration.setLastDeliveryStatus("FAILED_SIGNATURE");
            registration.setLastDeliveryAt(Instant.now());
            webhookRegistrationRepository.save(registration);
            throw new SecurityException("Invalid webhook HMAC SHA-256 signature.");
        }

        // 2. Replay Protection & Deduplication
        if (deliveryGuid != null && webhookDeliveryRepository.existsByDeliveryGuid(deliveryGuid)) {
            log.info("Duplicate webhook delivery detected (guid={}) for pipeline {}. Acknowledged idempotently.", deliveryGuid, pipelineId);
            return;
        }

        String payloadHash = computeSha256(rawPayload);

        try {
            JsonNode root = objectMapper.readTree(rawPayload);
            String branch = "";
            String commitSha = "";
            String triggerType = "WEBHOOK_PUSH";

            if ("push".equalsIgnoreCase(eventType)) {
                if (root.has("ref")) {
                    String ref = root.get("ref").asText();
                    branch = ref.replace("refs/heads/", "");
                }
                if (root.has("after")) {
                    commitSha = root.get("after").asText();
                }
                triggerType = "WEBHOOK_PUSH";
            } else if ("pull_request".equalsIgnoreCase(eventType)) {
                if (root.has("pull_request")) {
                    JsonNode prNode = root.get("pull_request");
                    if (prNode.has("head")) {
                        commitSha = prNode.get("head").has("sha") ? prNode.get("head").get("sha").asText() : "";
                        branch = prNode.get("head").has("ref") ? prNode.get("head").get("ref").asText() : "";
                    }
                }
                triggerType = "WEBHOOK_PULL_REQUEST";
            }

            QubePipeline pipeline = registration.getPipeline();
            if (commitSha == null || commitSha.isBlank() || "0000000000000000000000000000000000000000".equals(commitSha)) {
                log.info("Ignored webhook event with empty or zero commit SHA on branch '{}'", branch);
                return;
            }

            // 3. Trigger Pipeline Execution
            log.info("Dispatching pipeline execution for pipeline '{}' triggered by webhook event '{}' on branch '{}', commit '{}'",
                    pipeline.getName(), eventType, branch, commitSha);

            pipelineExecutionService.triggerExecution(
                    pipelineId,
                    TriggerPipelineRequest.builder()
                            .commitSha(commitSha)
                            .branch(branch.isBlank() ? pipeline.getBranch() : branch)
                            .triggerType(triggerType)
                            .build(),
                    "webhook:" + registration.getRepositoryProvider().name().toLowerCase()
            );

            // 4. Record Successful Delivery
            registration.setLastDeliveryAt(Instant.now());
            registration.setLastDeliveryStatus("SUCCESS");
            webhookRegistrationRepository.save(registration);

            webhookDeliveryRepository.save(GitHubWebhookDelivery.builder()
                    .deliveryGuid(deliveryGuid != null ? deliveryGuid : UUID.randomUUID().toString())
                    .eventType(eventType)
                    .repositoryFullName(registration.getRepositoryFullName())
                    .payloadHash(payloadHash)
                    .processingStatus("PROCESSED")
                    .processedAt(Instant.now())
                    .createdAt(Instant.now())
                    .build());

        } catch (Exception e) {
            log.error("Failed to process webhook for pipeline {}: {}", pipelineId, e.getMessage(), e);
            registration.setLastDeliveryAt(Instant.now());
            registration.setLastDeliveryStatus("FAILED: " + e.getMessage());
            webhookRegistrationRepository.save(registration);
            throw new RuntimeException("Webhook processing error: " + e.getMessage(), e);
        }
    }

    @Override
    public boolean verifyHmacSignature(byte[] payload, String signatureHeader, String secret) {
        if (signatureHeader == null || !signatureHeader.startsWith("sha256=")) {
            return false;
        }
        if (secret == null || secret.isBlank()) {
            return false;
        }

        String expectedSignature = signatureHeader.substring("sha256=".length()).trim();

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
            log.error("HMAC verification calculation failed: {}", e.getMessage());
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

    private WebhookRegistrationDTO mapToDTO(WebhookRegistration entity) {
        return WebhookRegistrationDTO.builder()
                .id(entity.getId())
                .pipelineId(entity.getPipeline().getId())
                .repositoryProvider(entity.getRepositoryProvider())
                .repositoryFullName(entity.getRepositoryFullName())
                .externalWebhookId(entity.getExternalWebhookId())
                .webhookUrl(entity.getWebhookUrl())
                .status(entity.getStatus())
                .subscribedEvents(entity.getSubscribedEvents())
                .lastDeliveryAt(entity.getLastDeliveryAt())
                .lastDeliveryStatus(entity.getLastDeliveryStatus())
                .build();
    }
}

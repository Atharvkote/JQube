package net.jqube.server.services.github;

import net.jqube.server.dtos.github.GitHubWebhookDeliveryDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface GitHubWebhookService {

    /**
     * Validates HMAC SHA-256 signature and processes webhook payload idempotently.
     */
    void processWebhook(
            String deliveryGuid,
            String eventType,
            String signatureHeader,
            byte[] rawPayload
    );

    /**
     * Verifies that the payload signature matches the configured webhook secret using constant-time HMAC SHA-256.
     */
    boolean verifySignature(byte[] payload, String signatureHeader);

    /**
     * Retrieves paged webhook delivery log history.
     */
    Page<GitHubWebhookDeliveryDTO> getDeliveries(String eventType, String repositoryFullName, Pageable pageable);

    /**
     * Retrieves detailed record for a webhook delivery by ID.
     */
    GitHubWebhookDeliveryDTO getDelivery(UUID id);

    /**
     * Retries execution of a recorded webhook delivery.
     */
    GitHubWebhookDeliveryDTO retryDelivery(UUID id);
}

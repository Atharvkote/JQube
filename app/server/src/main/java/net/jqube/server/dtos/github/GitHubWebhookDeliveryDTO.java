package net.jqube.server.dtos.github;

import lombok.Builder;
import java.time.Instant;
import java.util.UUID;

@Builder
public record GitHubWebhookDeliveryDTO(
        UUID id,
        String deliveryGuid,
        String eventType,
        String repositoryFullName,
        String payloadHash,
        Instant processedAt,
        String processingStatus,
        String errorMessage,
        Instant createdAt
) {}

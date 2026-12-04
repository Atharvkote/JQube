package net.jqube.server.services.pipeline;

import net.jqube.server.dtos.pipeline.WebhookRegistrationDTO;

import java.util.UUID;

public interface WebhookManagementService {

    WebhookRegistrationDTO registerWebhook(UUID pipelineId, String callbackBaseUrl, String username);

    void unregisterWebhook(UUID pipelineId);

    WebhookRegistrationDTO getWebhookStatus(UUID pipelineId);

    void processIncomingWebhook(
            UUID pipelineId,
            String deliveryGuid,
            String eventType,
            String signatureHeader,
            byte[] rawPayload
    );

    boolean verifyHmacSignature(byte[] payload, String signatureHeader, String secret);
}

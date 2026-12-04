package net.jqube.server.dtos.pipeline;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.RepositoryProvider;
import net.jqube.server.enums.WebhookStatus;

import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WebhookRegistrationDTO {
    private UUID id;
    private UUID pipelineId;
    private RepositoryProvider repositoryProvider;
    private String repositoryFullName;
    private String externalWebhookId;
    private String webhookUrl;
    private WebhookStatus status;
    private String subscribedEvents;
    private Instant lastDeliveryAt;
    private String lastDeliveryStatus;
}

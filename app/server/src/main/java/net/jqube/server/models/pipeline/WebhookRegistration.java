package net.jqube.server.models.pipeline;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.RepositoryProvider;
import net.jqube.server.enums.WebhookStatus;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "webhook_registrations")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WebhookRegistration {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pipeline_id", nullable = false)
    private QubePipeline pipeline;

    @Enumerated(EnumType.STRING)
    @Column(name = "repository_provider", nullable = false)
    @Builder.Default
    private RepositoryProvider repositoryProvider = RepositoryProvider.GITHUB;

    @Column(name = "repository_full_name", nullable = false)
    private String repositoryFullName;

    @Column(name = "external_webhook_id")
    private String externalWebhookId;

    @Column(name = "webhook_url", nullable = false, length = 500)
    private String webhookUrl;

    @Column(name = "webhook_secret", nullable = false)
    private String webhookSecret;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private WebhookStatus status = WebhookStatus.ACTIVE;

    @Column(name = "subscribed_events", nullable = false)
    @Builder.Default
    private String subscribedEvents = "push,pull_request";

    @Column(name = "last_delivery_at")
    private Instant lastDeliveryAt;

    @Column(name = "last_delivery_status")
    private String lastDeliveryStatus;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

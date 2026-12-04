package net.jqube.server.models.github;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
        name = "github_webhook_deliveries",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_webhook_delivery_guid", columnNames = {"delivery_guid"})
        },
        indexes = {
                @Index(name = "idx_webhook_delivery_guid", columnList = "delivery_guid"),
                @Index(name = "idx_webhook_event_type", columnList = "event_type")
        }
)
public class GitHubWebhookDelivery {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "delivery_guid", nullable = false, length = 100, unique = true)
    private String deliveryGuid;

    @Column(name = "event_type", nullable = false, length = 50)
    private String eventType;

    @Column(name = "repository_full_name", length = 255)
    private String repositoryFullName;

    @Column(name = "payload_hash", nullable = false, length = 64)
    private String payloadHash;

    @Column(name = "processed_at", nullable = false)
    @Builder.Default
    private Instant processedAt = Instant.now();

    @Column(name = "processing_status", nullable = false, length = 50)
    @Builder.Default
    private String processingStatus = "PROCESSED";

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

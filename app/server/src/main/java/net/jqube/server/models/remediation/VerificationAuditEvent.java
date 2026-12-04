package net.jqube.server.models.remediation;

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
        name = "verification_audit_events",
        indexes = {
                @Index(name = "idx_verification_audit_qube", columnList = "qube_id, created_at"),
                @Index(name = "idx_verification_audit_target", columnList = "target_type, target_id")
        }
)
public class VerificationAuditEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(name = "target_type", nullable = false, length = 50)
    private String targetType; // FINDING, CAMPAIGN, POLICY, EXCEPTION

    @Column(name = "target_id", nullable = false)
    private UUID targetId;

    @Column(nullable = false, length = 50)
    private String action; // EXCEPTION_CREATED, EXCEPTION_EXPIRED, EXCEPTION_REVOKED, VERIFICATION_EVALUATED

    @Column(name = "actor_id")
    private UUID actorId;

    @Column(name = "actor_username")
    private String actorUsername;

    @Column(name = "previous_state", length = 50)
    private String previousState;

    @Column(name = "new_state", length = 50)
    private String newState;

    @Column(name = "details_json", columnDefinition = "TEXT")
    private String detailsJson;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

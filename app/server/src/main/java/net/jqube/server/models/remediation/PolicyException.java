package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.models.scans.ScanFinding;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
        name = "policy_exceptions",
        indexes = {
                @Index(name = "idx_policy_exceptions_qube", columnList = "qube_id"),
                @Index(name = "idx_policy_exceptions_finding", columnList = "finding_id"),
                @Index(name = "idx_policy_exceptions_status", columnList = "status"),
                @Index(name = "idx_policy_exceptions_expires", columnList = "expires_at")
        }
)
public class PolicyException {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "finding_id", nullable = false)
    private ScanFinding finding;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "policy_id")
    private SecurityPolicy policy;

    @Column(name = "exception_type", nullable = false, length = 50)
    @Builder.Default
    private String exceptionType = "ACCEPTED_RISK"; // FALSE_POSITIVE, ACCEPTED_RISK, MITIGATING_CONTROL

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(columnDefinition = "TEXT")
    private String justification;

    @Column(name = "approved_by", nullable = false)
    private UUID approvedBy;

    @Column(name = "approved_by_username")
    private String approvedByUsername;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String status = "ACTIVE"; // ACTIVE, EXPIRED, REVOKED

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();

    public boolean isExpired() {
        return expiresAt != null && Instant.now().isAfter(expiresAt);
    }
}

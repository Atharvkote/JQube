package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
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
        name = "security_policies",
        indexes = {
                @Index(name = "idx_security_policies_qube", columnList = "qube_id"),
                @Index(name = "idx_security_policies_active", columnList = "active")
        }
)
public class SecurityPolicy {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "qube_id")
    private UUID qubeId;

    @Column(name = "policy_name", nullable = false)
    private String policyName;

    @Column(name = "policy_version", nullable = false, length = 50)
    @Builder.Default
    private String policyVersion = "1.0.0";

    @Column(name = "min_severity_gate", nullable = false, length = 50)
    @Builder.Default
    private String minSeverityGate = "HIGH";

    @Column(name = "require_build", nullable = false)
    @Builder.Default
    private Boolean requireBuild = true;

    @Column(name = "require_unit_tests", nullable = false)
    @Builder.Default
    private Boolean requireUnitTests = true;

    @Column(name = "require_rescan", nullable = false)
    @Builder.Default
    private Boolean requireRescan = true;

    @Column(name = "require_human_review", nullable = false)
    @Builder.Default
    private Boolean requireHumanReview = true;

    @Column(name = "evidence_expiry_days", nullable = false)
    @Builder.Default
    private Integer evidenceExpiryDays = 30;

    @Column(name = "allow_missing_build", nullable = false)
    @Builder.Default
    private Boolean allowMissingBuild = false;

    @Column(name = "allow_missing_tests", nullable = false)
    @Builder.Default
    private Boolean allowMissingTests = false;

    @Column(nullable = false)
    @Builder.Default
    private Boolean active = true;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.DeliveryStatus;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.qube.Qube;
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
        name = "remediation_deliveries",
        indexes = {
                @Index(name = "idx_remediation_deliveries_candidate", columnList = "candidate_id"),
                @Index(name = "idx_remediation_deliveries_qube", columnList = "qube_id"),
                @Index(name = "idx_remediation_deliveries_branch", columnList = "branch_name"),
                @Index(name = "idx_remediation_deliveries_status", columnList = "status")
        }
)
public class RemediationDelivery {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id", nullable = false)
    private RemediationCandidate candidate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "revision_id")
    private RemediationRevision revision;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "verification_run_id")
    private VerificationRun verificationRun;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "qube_id", nullable = false)
    private Qube qube;

    @Column(name = "repository_owner", nullable = false)
    private String repositoryOwner;

    @Column(name = "repository_name", nullable = false)
    private String repositoryName;

    @Column(name = "base_branch", nullable = false)
    private String baseBranch;

    @Column(name = "base_commit_sha", nullable = false, length = 64)
    private String baseCommitSha;

    @Column(name = "branch_name", nullable = false)
    private String branchName;

    @Column(name = "commit_sha", length = 64)
    private String commitSha;

    @Column(name = "patch_hash", nullable = false, length = 64)
    private String patchHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    @Builder.Default
    private DeliveryStatus status = DeliveryStatus.PENDING;

    @Column(name = "delivery_error", columnDefinition = "TEXT")
    private String deliveryError;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "delivered_by_user_id")
    private User deliveredByUser;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

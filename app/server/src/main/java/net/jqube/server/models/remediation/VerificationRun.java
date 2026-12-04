package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.enums.VerificationStatus;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
        name = "verification_runs",
        indexes = {
                @Index(name = "idx_verification_runs_candidate", columnList = "candidate_id, created_at"),
                @Index(name = "idx_verification_runs_revision", columnList = "revision_id")
        }
)
public class VerificationRun {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id", nullable = false)
    private RemediationCandidate candidate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "revision_id", nullable = false)
    private RemediationRevision revision;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private VerificationStatus status = VerificationStatus.RUNNING;

    @Enumerated(EnumType.STRING)
    @Column(name = "policy_decision", nullable = false, length = 30)
    @Builder.Default
    private PolicyDecision policyDecision = PolicyDecision.BLOCKED;

    @Column(name = "policy_decision_reason", columnDefinition = "TEXT")
    private String policyDecisionReason;

    @Column(name = "policy_version", nullable = false, length = 20)
    @Builder.Default
    private String policyVersion = "1.0.0";

    @Column(name = "base_commit_sha", nullable = false, length = 64)
    private String baseCommitSha;

    @Column(name = "candidate_snapshot_id", nullable = false, length = 64)
    private String candidateSnapshotId;

    @Column(name = "patch_hash", nullable = false, length = 64)
    private String patchHash;

    @Column(name = "evidence_checksum", length = 64)
    private String evidenceChecksum;

    @Column(name = "verification_engine_version", nullable = false, length = 20)
    @Builder.Default
    private String verificationEngineVersion = "1.0.0";

    @Column(name = "started_at", nullable = false)
    @Builder.Default
    private Instant startedAt = Instant.now();

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "duration_ms")
    private Long durationMs;

    @Column(name = "failure_reason", columnDefinition = "TEXT")
    private String failureReason;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @OneToMany(mappedBy = "verificationRun", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<VerificationEvidence> evidenceList = new ArrayList<>();
}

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
        name = "remediation_revisions",
        indexes = {
                @Index(name = "idx_remediation_revisions_patch_hash", columnList = "patch_hash"),
                @Index(name = "idx_remediation_revisions_candidate", columnList = "candidate_id, created_at")
        },
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_remediation_revisions_candidate_num", columnNames = {"candidate_id", "revision_number"})
        }
)
public class RemediationRevision {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id", nullable = false)
    private RemediationCandidate candidate;

    @Column(name = "revision_number", nullable = false)
    private Integer revisionNumber;

    @Column(name = "scan_job_id", nullable = false)
    private UUID scanJobId;

    @Column(name = "finding_id")
    private UUID findingId;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(name = "base_commit_sha", nullable = false, length = 64)
    private String baseCommitSha;

    @Column(name = "candidate_snapshot_id", nullable = false, length = 64)
    private String candidateSnapshotId;

    @Column(name = "file_path", nullable = false, length = 1000)
    private String filePath;

    @Column(name = "patch_hash", nullable = false, length = 64)
    private String patchHash;

    @Column(name = "original_code", columnDefinition = "TEXT")
    private String originalCode;

    @Column(name = "patched_code", columnDefinition = "TEXT")
    private String patchedCode;

    @Column(name = "unified_diff", nullable = false, columnDefinition = "TEXT")
    private String unifiedDiff;

    @Column(name = "rationale", columnDefinition = "TEXT")
    private String rationale;

    @Column(name = "agent_model", length = 100)
    private String agentModel;

    @Column(name = "agent_version", length = 50)
    private String agentVersion;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @Column(name = "created_by")
    private UUID createdBy;
}

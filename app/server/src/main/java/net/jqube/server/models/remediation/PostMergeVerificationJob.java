package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.PostMergeJobStatus;
import net.jqube.server.enums.PostMergeOutcome;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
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
        name = "post_merge_verification_jobs",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_post_merge_jobs_candidate_commit", columnNames = {"candidate_id", "merge_commit_sha"})
        },
        indexes = {
                @Index(name = "idx_post_merge_jobs_candidate", columnList = "candidate_id"),
                @Index(name = "idx_post_merge_jobs_scan_job", columnList = "scan_job_id"),
                @Index(name = "idx_post_merge_jobs_merge_sha", columnList = "merge_commit_sha"),
                @Index(name = "idx_post_merge_jobs_status", columnList = "status"),
                @Index(name = "idx_post_merge_jobs_outcome", columnList = "outcome")
        }
)
public class PostMergeVerificationJob {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id", nullable = false)
    private RemediationCandidate candidate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "delivery_id", nullable = false)
    private RemediationDelivery delivery;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pr_record_id", nullable = false)
    private PullRequestRecord prRecord;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "qube_id", nullable = false)
    private Qube qube;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scan_job_id")
    private ScanJob scanJob;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "baseline_scan_id")
    private ScanJob baselineScan;

    @Column(name = "merge_commit_sha", nullable = false, length = 64)
    private String mergeCommitSha;

    @Column(name = "base_commit_sha", nullable = false, length = 64)
    private String baseCommitSha;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    @Builder.Default
    private PostMergeJobStatus status = PostMergeJobStatus.PENDING;

    @Enumerated(EnumType.STRING)
    @Column(length = 50)
    private PostMergeOutcome outcome;

    @Column(name = "comparison_summary_json", columnDefinition = "TEXT")
    private String comparisonSummaryJson;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "resolved_finding_id")
    private ScanFinding resolvedFinding;

    @Column(name = "failure_reason", columnDefinition = "TEXT")
    private String failureReason;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

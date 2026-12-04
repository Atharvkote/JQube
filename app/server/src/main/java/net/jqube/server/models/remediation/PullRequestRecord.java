package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.CIStatus;
import net.jqube.server.enums.PullRequestState;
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
        name = "pull_request_records",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_pr_records_repo_number", columnNames = {"repository_owner", "repository_name", "pull_request_number"}),
                @UniqueConstraint(name = "uk_pr_records_delivery", columnNames = {"delivery_id"})
        },
        indexes = {
                @Index(name = "idx_pr_records_head_sha", columnList = "head_sha"),
                @Index(name = "idx_pr_records_candidate", columnList = "candidate_id"),
                @Index(name = "idx_pr_records_state_ci", columnList = "state, ci_status")
        }
)
public class PullRequestRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "delivery_id", nullable = false, unique = true)
    private RemediationDelivery delivery;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id", nullable = false)
    private RemediationCandidate candidate;

    @Column(name = "github_repository_id")
    private Long githubRepositoryId;

    @Column(name = "repository_owner", nullable = false)
    private String repositoryOwner;

    @Column(name = "repository_name", nullable = false)
    private String repositoryName;

    @Column(name = "pull_request_number", nullable = false)
    private Integer pullRequestNumber;

    @Column(name = "pull_request_url", nullable = false, length = 1000)
    private String pullRequestUrl;

    @Column(name = "head_sha", nullable = false, length = 64)
    private String headSha;

    @Column(name = "base_sha", nullable = false, length = 64)
    private String baseSha;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    @Builder.Default
    private PullRequestState state = PullRequestState.OPEN;

    @Enumerated(EnumType.STRING)
    @Column(name = "ci_status", nullable = false, length = 50)
    @Builder.Default
    private CIStatus ciStatus = CIStatus.PENDING;

    @Column(name = "ci_summary", columnDefinition = "TEXT")
    private String ciSummary;

    @Column(name = "is_stale", nullable = false)
    @Builder.Default
    private Boolean isStale = false;

    @Column(name = "merged_at")
    private Instant mergedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "merge_commit_sha", length = 64)
    private String mergeCommitSha;

    @Column(name = "merged_by", length = 100)
    private String mergedBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

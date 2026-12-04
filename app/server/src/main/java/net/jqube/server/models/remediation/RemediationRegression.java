package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.models.scans.ScanFinding;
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
        name = "remediation_regressions",
        indexes = {
                @Index(name = "idx_regressions_candidate", columnList = "candidate_id"),
                @Index(name = "idx_regressions_post_merge_job", columnList = "post_merge_job_id"),
                @Index(name = "idx_regressions_rule_file", columnList = "rule_id, file_path")
        }
)
public class RemediationRegression {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id", nullable = false)
    private RemediationCandidate candidate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "post_merge_job_id", nullable = false)
    private PostMergeVerificationJob postMergeJob;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "finding_id")
    private ScanFinding finding;

    @Column(name = "rule_id", nullable = false)
    private String ruleId;

    @Column(name = "file_path", nullable = false, length = 1000)
    private String filePath;

    @Column(nullable = false, length = 50)
    private String severity;

    @Column(nullable = false, length = 500)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "merge_commit_sha", nullable = false, length = 64)
    private String mergeCommitSha;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

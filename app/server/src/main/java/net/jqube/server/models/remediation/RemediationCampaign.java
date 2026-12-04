package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.CampaignStatus;
import net.jqube.server.enums.PolicyDecision;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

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
        name = "remediation_campaigns",
        indexes = {
                @Index(name = "idx_remediation_campaigns_qube", columnList = "qube_id"),
                @Index(name = "idx_remediation_campaigns_status", columnList = "status"),
                @Index(name = "idx_remediation_campaigns_repo", columnList = "repository_owner, repository_name")
        }
)
public class RemediationCampaign {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(name = "campaign_name", nullable = false, length = 255)
    private String campaignName;

    @Column(name = "repository_owner", nullable = false, length = 255)
    private String repositoryOwner;

    @Column(name = "repository_name", nullable = false, length = 255)
    private String repositoryName;

    @Column(name = "base_commit_sha", nullable = false, length = 64)
    private String baseCommitSha;

    @Column(name = "target_branch", nullable = false, length = 255)
    private String targetBranch;

    @Column(name = "remediation_branch", length = 255)
    private String remediationBranch;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    @Builder.Default
    private CampaignStatus status = CampaignStatus.DRAFT;

    @Enumerated(EnumType.STRING)
    @Column(name = "policy_decision", length = 50)
    @Builder.Default
    private PolicyDecision policyDecision = PolicyDecision.REQUIRES_HUMAN_REVIEW;

    @Column(name = "failure_reason", columnDefinition = "TEXT")
    private String failureReason;

    @Column(name = "total_findings", nullable = false)
    @Builder.Default
    private Integer totalFindings = 0;

    @Column(name = "successful_findings", nullable = false)
    @Builder.Default
    private Integer successfulFindings = 0;

    @Column(name = "failed_findings", nullable = false)
    @Builder.Default
    private Integer failedFindings = 0;

    @Column(name = "unresolved_findings", nullable = false)
    @Builder.Default
    private Integer unresolvedFindings = 0;

    @Column(name = "unified_patch", columnDefinition = "TEXT")
    private String unifiedPatch;

    @Column(name = "patch_set_hash", length = 64)
    private String patchSetHash;

    @Column(name = "pull_request_number")
    private Integer pullRequestNumber;

    @Column(name = "pull_request_url", length = 1000)
    private String pullRequestUrl;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "approved_by")
    private UUID approvedBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    @Builder.Default
    private Long version = 0L;

    @OneToMany(mappedBy = "campaign", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<RemediationCampaignFinding> findings = new ArrayList<>();

    @OneToMany(mappedBy = "campaign", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<RemediationCampaignChange> changes = new ArrayList<>();

    @OneToMany(mappedBy = "campaign", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<RemediationCampaignJob> jobs = new ArrayList<>();

    @OneToMany(mappedBy = "campaign", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<RemediationCampaignEvidence> evidence = new ArrayList<>();
}

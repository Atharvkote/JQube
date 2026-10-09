package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.enums.VerificationStatus;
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
        name = "remediation_candidates",
        indexes = {
                @Index(name = "idx_remediation_candidates_scan_job", columnList = "scan_job_id"),
                @Index(name = "idx_remediation_candidates_qube", columnList = "qube_id"),
                @Index(name = "idx_remediation_candidates_finding", columnList = "finding_id"),
                @Index(name = "idx_remediation_candidates_status", columnList = "status")
        }
)
public class RemediationCandidate {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scan_job_id", nullable = false)
    private ScanJob scanJob;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "finding_id")
    private ScanFinding finding;

    @Column(name = "base_commit_sha", nullable = false, length = 64)
    private String baseCommitSha;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    @Builder.Default
    private RemediationStatus status = RemediationStatus.PATCH_READY;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "file_path", nullable = false, length = 1000)
    private String filePath;

    @Column(name = "original_code", columnDefinition = "TEXT")
    private String originalCode;

    @Column(name = "patched_code", columnDefinition = "TEXT")
    private String patchedCode;

    @Column(name = "unified_diff", nullable = false, columnDefinition = "TEXT")
    private String unifiedDiff;

    @Column(columnDefinition = "TEXT")
    private String rationale;

    @Column(name = "patch_hash", length = 64)
    private String patchHash;

    @Column(name = "model_provider", length = 50)
    private String modelProvider;

    @Column(name = "model_version", length = 50)
    private String modelVersion;

    @Enumerated(EnumType.STRING)
    @Column(name = "verification_status", nullable = false, length = 50)
    @Builder.Default
    private VerificationStatus verificationStatus = VerificationStatus.NOT_RUN;

    @Column(name = "verification_evidence_json", columnDefinition = "TEXT")
    private String verificationEvidenceJson;

    @Column(name = "verification_logs", columnDefinition = "TEXT")
    private String verificationLogs;

    @Column(nullable = false)
    @Builder.Default
    private Boolean approved = false;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "approved_by")
    private UUID approvedBy;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "branch_name", length = 255)
    private String branchName;

    @Column(name = "commit_sha", length = 64)
    private String commitSha;

    @Column(name = "pull_request_number", length = 100)
    private String pullRequestNumber;

    @Column(name = "pull_request_url", length = 1000)
    private String pullRequestUrl;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

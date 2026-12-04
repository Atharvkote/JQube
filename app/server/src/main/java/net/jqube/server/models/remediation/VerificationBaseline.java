package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.models.scans.ScanJob;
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
        name = "verification_baselines",
        indexes = {
                @Index(name = "idx_verification_baselines_qube_branch", columnList = "qube_id, branch"),
                @Index(name = "idx_verification_baselines_commit", columnList = "commit_sha")
        }
)
public class VerificationBaseline {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(nullable = false)
    private String branch;

    @Column(name = "commit_sha", nullable = false, length = 64)
    private String commitSha;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scan_job_id")
    private ScanJob scanJob;

    @Column(name = "total_findings", nullable = false)
    @Builder.Default
    private Integer totalFindings = 0;

    @Column(name = "baseline_fingerprint", nullable = false, length = 64)
    private String baselineFingerprint;

    @Column(name = "findings_json", columnDefinition = "TEXT")
    private String findingsJson;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

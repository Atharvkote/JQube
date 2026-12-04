package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.enums.EvidenceCheckType;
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
        name = "verification_evidence",
        indexes = {
                @Index(name = "idx_verification_evidence_run_type", columnList = "verification_run_id, check_type")
        }
)
public class VerificationEvidence {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "verification_run_id", nullable = false)
    private VerificationRun verificationRun;

    @Enumerated(EnumType.STRING)
    @Column(name = "check_type", nullable = false, length = 50)
    private EvidenceCheckType checkType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private EvidenceCheckStatus status;

    @Column(name = "tool_name", nullable = false, length = 50)
    private String toolName;

    @Column(name = "tool_version", length = 50)
    private String toolVersion;

    @Column(columnDefinition = "TEXT")
    private String command;

    @Column(name = "exit_code")
    private Integer exitCode;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "duration_ms")
    private Long durationMs;

    @Column(name = "result_summary_json", columnDefinition = "TEXT")
    private String resultSummaryJson;

    @Column(name = "output_excerpt", columnDefinition = "TEXT")
    private String outputExcerpt;

    @Column(name = "artifact_reference", length = 500)
    private String artifactReference;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

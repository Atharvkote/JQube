package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.models.scans.ScanFinding;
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
        name = "ai_analyses",
        indexes = {
                @Index(name = "idx_ai_analyses_finding", columnList = "finding_id"),
                @Index(name = "idx_ai_analyses_scan_job", columnList = "scan_job_id")
        }
)
public class AIFindingAnalysis {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "finding_id", nullable = false)
    private ScanFinding finding;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scan_job_id", nullable = false)
    private ScanJob scanJob;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(name = "root_cause", columnDefinition = "TEXT")
    private String rootCause;

    @Column(name = "vulnerability_explanation", columnDefinition = "TEXT")
    private String vulnerabilityExplanation;

    @Column(name = "attack_scenario", columnDefinition = "TEXT")
    private String attackScenario;

    @Column(name = "technical_impact", columnDefinition = "TEXT")
    private String technicalImpact;

    @Column(name = "business_impact", columnDefinition = "TEXT")
    private String businessImpact;

    @Column(name = "confidence_score")
    @Builder.Default
    private Integer confidenceScore = 90;

    @Column(name = "recommended_fix", columnDefinition = "TEXT")
    private String recommendedFix;

    @Column(name = "verification_plan", columnDefinition = "TEXT")
    private String verificationPlan;

    @Column(name = "contextual_priority", length = 30)
    @Builder.Default
    private String contextualPriority = "MEDIUM";

    @Column(name = "priority_reasoning", columnDefinition = "TEXT")
    private String priorityReasoning;

    @Column(name = "model_provider", length = 50)
    private String modelProvider;

    @Column(name = "model_version", length = 50)
    private String modelVersion;

    @Column(name = "raw_response", columnDefinition = "TEXT")
    private String rawResponse;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

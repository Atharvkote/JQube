package net.jqube.server.models.remediation;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.RiskRating;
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
        name = "security_reports",
        indexes = {
                @Index(name = "idx_security_reports_scan_job", columnList = "scan_job_id"),
                @Index(name = "idx_security_reports_qube", columnList = "qube_id")
        }
)
public class SecurityReport {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scan_job_id", nullable = false)
    private ScanJob scanJob;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(name = "overall_risk_score", nullable = false)
    @Builder.Default
    private Double overallRiskScore = 0.0;

    @Enumerated(EnumType.STRING)
    @Column(name = "risk_rating", nullable = false, length = 30)
    @Builder.Default
    private RiskRating riskRating = RiskRating.LOW;

    @Column(name = "executive_summary", columnDefinition = "TEXT")
    private String executiveSummary;

    @Column(name = "summary_json", columnDefinition = "TEXT")
    private String summaryJson;

    @Column(name = "report_html", columnDefinition = "TEXT")
    private String reportHtml;

    @Column(name = "generated_by")
    private UUID generatedBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

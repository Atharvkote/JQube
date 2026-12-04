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
        name = "remediation_campaign_findings",
        indexes = {
                @Index(name = "idx_remediation_campaign_findings_campaign", columnList = "campaign_id"),
                @Index(name = "idx_remediation_campaign_findings_finding", columnList = "finding_id")
        },
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_remediation_campaign_finding", columnNames = {"campaign_id", "finding_id"})
        }
)
public class RemediationCampaignFinding {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "campaign_id", nullable = false)
    private RemediationCampaign campaign;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "finding_id", nullable = false)
    private ScanFinding finding;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "candidate_id")
    private RemediationCandidate candidate;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String status = "PENDING";

    @Column(name = "verification_result", length = 50)
    private String verificationResult;

    @Column(name = "failure_reason", columnDefinition = "TEXT")
    private String failureReason;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}

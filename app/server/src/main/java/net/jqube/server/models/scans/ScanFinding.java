package net.jqube.server.models.scans;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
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
        name = "scan_findings",
        indexes = {
                @Index(name = "idx_scan_findings_job", columnList = "scan_job_id"),
                @Index(name = "idx_scan_findings_qube", columnList = "qube_id"),
                @Index(name = "idx_scan_findings_fingerprint", columnList = "fingerprint"),
                @Index(name = "idx_scan_findings_severity", columnList = "severity")
        }
)
public class ScanFinding {

    @Id
    @GeneratedValue
    private UUID id;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "scan_job_id", nullable = false)
    private ScanJob scanJob;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(name = "tool_name", nullable = false, length = 50)
    private String toolName;

    @Column(name = "rule_id", nullable = false)
    private String ruleId;

    @Column(nullable = false, length = 500)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private FindingSeverity severity;

    @Column(name = "file_path", length = 1000)
    private String filePath;

    @Column(name = "line_start")
    private Integer lineStart;

    @Column(name = "line_end")
    private Integer lineEnd;

    @Column(length = 100)
    private String cve;

    @Column(length = 100)
    private String cwe;

    @Column(name = "cvss_score")
    private Double cvssScore;

    @Column(columnDefinition = "TEXT")
    private String remediation;

    @Column(name = "package_name")
    private String packageName;

    @Column(name = "installed_version", length = 100)
    private String installedVersion;

    @Column(name = "fixed_version", length = 100)
    private String fixedVersion;

    @Column(nullable = false)
    private String fingerprint;

    @Column(name = "metadata_json", columnDefinition = "TEXT")
    private String metadataJson;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private FindingStatus status = FindingStatus.OPEN;
}

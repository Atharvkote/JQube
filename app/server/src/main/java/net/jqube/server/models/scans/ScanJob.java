package net.jqube.server.models.scans;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.models.base.Auditable;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
        name = "scan_jobs",
        indexes = {
                @Index(
                        name = "idx_scan_jobs_qube",
                        columnList = "qube_id"
                ),
                @Index(
                        name = "idx_scan_jobs_repository",
                        columnList = "repository_id"
                ),
                @Index(
                        name = "idx_scan_jobs_status",
                        columnList = "status"
                )
        }
)
public class ScanJob extends Auditable {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(
            name = "qube_id",
            nullable = false
    )
    private UUID qubeId;

    @Column(
            name = "repository_id",
            nullable = false
    )
    private Long repositoryId;

    @Column(
            name = "commit_sha",
            nullable = false,
            length = 64
    )
    private String commitSha;

    @Enumerated(EnumType.STRING)
    @Column(
            name = "scan_type",
            length = 30
    )
    @Builder.Default
    private net.jqube.server.enums.ScanType scanType = net.jqube.server.enums.ScanType.ALL;

    @Enumerated(EnumType.STRING)
    @Column(
            name = "trigger_type",
            length = 30
    )
    @Builder.Default
    private net.jqube.server.enums.TriggerType triggerType = net.jqube.server.enums.TriggerType.MANUAL;

    @Enumerated(EnumType.STRING)
    @Column(
            nullable = false,
            length = 30
    )
    @Builder.Default
    private ScanStatus status = ScanStatus.QUEUED;

    @Column(
            nullable = false
    )
    @Builder.Default
    private Integer attempt = 0;

    @Column(
            name = "critical_count",
            nullable = false
    )
    @Builder.Default
    private Integer criticalCount = 0;

    @Column(
            name = "high_count",
            nullable = false
    )
    @Builder.Default
    private Integer highCount = 0;

    @Column(
            name = "medium_count",
            nullable = false
    )
    @Builder.Default
    private Integer mediumCount = 0;

    @Column(
            name = "low_count",
            nullable = false
    )
    @Builder.Default
    private Integer lowCount = 0;

    @Column(
            name = "total_findings",
            nullable = false
    )
    @Builder.Default
    private Integer totalFindings = 0;

    @Column(
            name = "result_location",
            length = 1000
    )
    private String resultLocation;

    @Column(
            name = "report_checksum",
            length = 64
    )
    private String reportChecksum;

    @Column(
            name = "schema_version",
            length = 20
    )
    private String schemaVersion;

    @Column(
            name = "worker_id",
            length = 100
    )
    private String workerId;

    @Column(name = "lease_expires_at")
    private Instant leaseExpiresAt;

    @Column(name = "last_heartbeat_at")
    private Instant lastHeartbeatAt;

    @Column(
            name = "max_attempts",
            nullable = false
    )
    @Builder.Default
    private Integer maxAttempts = 3;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(
            name = "error_message",
            columnDefinition = "TEXT"
    )
    private String errorMessage;
}
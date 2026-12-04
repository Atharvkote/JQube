package net.jqube.server.models.scans;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.models.qube.Qube;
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
        name = "scan_schedules",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_scan_schedules_qube", columnNames = {"qube_id"})
        },
        indexes = {
                @Index(name = "idx_scan_schedules_qube", columnList = "qube_id"),
                @Index(name = "idx_scan_schedules_enabled_next_run", columnList = "enabled, next_run_at")
        }
)
public class ScanSchedule {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "qube_id", nullable = false, unique = true)
    private Qube qube;

    @Column(nullable = false)
    @Builder.Default
    private Boolean enabled = true;

    @Column(name = "cron_expression", nullable = false, length = 100)
    @Builder.Default
    private String cronExpression = "0 0 * * * ?";

    @Column(name = "target_branch", nullable = false)
    @Builder.Default
    private String targetBranch = "main";

    @Column(name = "last_run_at")
    private Instant lastRunAt;

    @Column(name = "next_run_at")
    private Instant nextRunAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "last_scan_job_id")
    private ScanJob lastScanJob;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    @Builder.Default
    private Instant updatedAt = Instant.now();
}

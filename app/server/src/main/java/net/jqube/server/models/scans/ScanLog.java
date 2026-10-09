package net.jqube.server.models.scans;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(
        name = "scan_logs",
        indexes = {
                @Index(name = "idx_scan_logs_qube_time", columnList = "qube_id, timestamp"),
                @Index(name = "idx_scan_logs_job_time", columnList = "scan_job_id, timestamp")
        }
)
public class ScanLog {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "scan_job_id")
    private UUID scanJobId;

    @Column(name = "qube_id", nullable = false)
    private UUID qubeId;

    @Column(nullable = false, length = 50)
    private String source;

    @Column(name = "log_level", nullable = false, length = 20)
    @Builder.Default
    private String logLevel = "INFO";

    @Column(name = "event_type", length = 50)
    private String eventType;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String message;

    @Column(nullable = false)
    @Builder.Default
    private Instant timestamp = Instant.now();

    @Column(name = "sequence_num")
    private Long sequenceNum;
}

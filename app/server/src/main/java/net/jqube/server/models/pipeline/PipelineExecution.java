package net.jqube.server.models.pipeline;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.PipelineStatus;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.models.qube.Qube;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "pipeline_executions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PipelineExecution {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pipeline_id", nullable = false)
    private QubePipeline pipeline;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "qube_id", nullable = false)
    private Qube qube;

    @Column(name = "execution_number", nullable = false)
    private Long executionNumber;

    @Column(name = "trigger_type", nullable = false)
    private String triggerType;

    @Column(name = "commit_sha", nullable = false, length = 64)
    private String commitSha;

    @Column(nullable = false)
    private String branch;

    @Column(name = "triggered_by")
    private String triggeredBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private PipelineStatus status = PipelineStatus.QUEUED;

    @Enumerated(EnumType.STRING)
    @Column(name = "policy_decision")
    private PolicyDecision policyDecision;

    @Column(name = "evidence_gate_passed")
    private Boolean evidenceGatePassed;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "duration_ms")
    private Long durationMs;

    @Column(name = "summary_json", columnDefinition = "TEXT")
    private String summaryJson;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @OneToMany(mappedBy = "execution", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("stageOrder ASC")
    @Builder.Default
    private List<PipelineStageExecution> stageExecutions = new ArrayList<>();

    @OneToMany(mappedBy = "execution", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @Builder.Default
    private List<PipelineArtifact> artifacts = new ArrayList<>();
}

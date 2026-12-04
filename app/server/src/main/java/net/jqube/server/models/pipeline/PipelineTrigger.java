package net.jqube.server.models.pipeline;

import jakarta.persistence.*;
import lombok.*;
import net.jqube.server.enums.PipelineTriggerType;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "pipeline_triggers")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PipelineTrigger {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "pipeline_id", nullable = false)
    private QubePipeline pipeline;

    @Enumerated(EnumType.STRING)
    @Column(name = "trigger_type", nullable = false)
    private PipelineTriggerType triggerType;

    @Column(name = "branch_filter")
    private String branchFilter;

    @Column(name = "is_enabled", nullable = false)
    @Builder.Default
    private Boolean isEnabled = true;

    @Column(name = "created_at", nullable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}

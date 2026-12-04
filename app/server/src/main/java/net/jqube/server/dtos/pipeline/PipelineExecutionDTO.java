package net.jqube.server.dtos.pipeline;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.PipelineStatus;
import net.jqube.server.enums.PolicyDecision;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PipelineExecutionDTO {
    private UUID id;
    private UUID pipelineId;
    private String pipelineName;
    private UUID qubeId;
    private Long executionNumber;
    private String triggerType;
    private String commitSha;
    private String branch;
    private String triggeredBy;
    private PipelineStatus status;
    private PolicyDecision policyDecision;
    private Boolean evidenceGatePassed;
    private Instant startedAt;
    private Instant completedAt;
    private Long durationMs;
    private String summaryJson;
    private UUID scanJobId;
    private Instant createdAt;

    @Builder.Default
    private List<PipelineStageExecutionDTO> stageExecutions = new ArrayList<>();
}

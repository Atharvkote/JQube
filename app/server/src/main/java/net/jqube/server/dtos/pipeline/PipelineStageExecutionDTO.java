package net.jqube.server.dtos.pipeline;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.PipelineStageType;
import net.jqube.server.enums.PipelineStatus;

import java.time.Instant;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PipelineStageExecutionDTO {
    private UUID id;
    private UUID stageId;
    private PipelineStageType stageType;
    private String stageName;
    private Integer stageOrder;
    private PipelineStatus status;
    private Integer exitCode;
    private String logs;
    private String artifactReferences;
    private Instant startedAt;
    private Instant completedAt;
    private Long durationMs;
    private String errorMessage;
}

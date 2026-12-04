package net.jqube.server.dtos.pipeline;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.PipelineStageType;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PipelineStageDTO {
    private UUID id;
    private PipelineStageType stageType;
    private String stageName;
    private Integer stageOrder;
    private Boolean isEnabled;
    private Boolean isMandatory;
    private String commandOverride;
    private String configJson;
}

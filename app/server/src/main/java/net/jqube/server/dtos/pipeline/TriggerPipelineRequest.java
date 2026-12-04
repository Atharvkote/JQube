package net.jqube.server.dtos.pipeline;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TriggerPipelineRequest {
    private String commitSha;
    private String branch;
    private String triggerType;
}

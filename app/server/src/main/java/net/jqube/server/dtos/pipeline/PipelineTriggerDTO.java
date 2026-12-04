package net.jqube.server.dtos.pipeline;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.PipelineTriggerType;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PipelineTriggerDTO {
    private UUID id;
    private PipelineTriggerType triggerType;
    private String branchFilter;
    private Boolean isEnabled;
}

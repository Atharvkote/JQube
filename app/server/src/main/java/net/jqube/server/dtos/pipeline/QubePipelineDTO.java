package net.jqube.server.dtos.pipeline;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryProvider;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QubePipelineDTO {
    private UUID id;
    private UUID qubeId;
    private String name;
    private String description;
    private RepositoryProvider repositoryProvider;
    private String repositoryFullName;
    private String branch;
    private BuildTool buildTool;
    private String buildCommand;
    private String testCommand;
    private String workingDirectory;
    private Integer timeoutSeconds;
    private Boolean isActive;
    private String createdBy;
    private Instant createdAt;
    private Instant updatedAt;

    @Builder.Default
    private List<PipelineStageDTO> stages = new ArrayList<>();

    @Builder.Default
    private List<PipelineSecretDTO> secrets = new ArrayList<>();

    @Builder.Default
    private List<PipelineTriggerDTO> triggers = new ArrayList<>();

    private WebhookRegistrationDTO webhook;
}

package net.jqube.server.dtos.pipeline;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryProvider;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreatePipelineRequest {

    @NotNull(message = "qubeId is required")
    private UUID qubeId;

    @NotBlank(message = "Pipeline name is required")
    private String name;

    private String description;

    @Builder.Default
    private RepositoryProvider repositoryProvider = RepositoryProvider.GITHUB;

    @NotBlank(message = "repositoryFullName is required")
    private String repositoryFullName;

    @Builder.Default
    private String branch = "main";

    @Builder.Default
    private BuildTool buildTool = BuildTool.MAVEN;

    private String buildCommand;
    private String testCommand;

    @Builder.Default
    private String workingDirectory = ".";

    @Builder.Default
    private Integer timeoutSeconds = 600;

    @Builder.Default
    private List<PipelineStageDTO> stages = new ArrayList<>();

    @Builder.Default
    private List<PipelineSecretDTO> secrets = new ArrayList<>();

    @Builder.Default
    private List<PipelineTriggerDTO> triggers = new ArrayList<>();

    @Builder.Default
    private Boolean registerWebhook = false;
}

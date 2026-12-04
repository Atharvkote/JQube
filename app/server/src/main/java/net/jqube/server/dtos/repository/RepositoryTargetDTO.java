package net.jqube.server.dtos.repository;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryEcosystem;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RepositoryTargetDTO {
    private String name;
    private String path;
    private RepositoryEcosystem ecosystem;
    private BuildTool buildTool;
    private String manifestFile;
    private String lockfile;
    private String suggestedInstallCommand;
    private String suggestedBuildCommand;
    private String suggestedTestCommand;
    private boolean primary;
}

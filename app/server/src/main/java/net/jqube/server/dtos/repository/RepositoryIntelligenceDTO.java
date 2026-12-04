package net.jqube.server.dtos.repository;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryEcosystem;
import net.jqube.server.services.remediation.PackageManagerDetectionService.DetectionStatus;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RepositoryIntelligenceDTO {
    @Builder.Default
    private DetectionStatus status = DetectionStatus.RESOLVED;

    @Builder.Default
    private RepositoryEcosystem primaryEcosystem = RepositoryEcosystem.UNKNOWN;

    @Builder.Default
    private BuildTool primaryBuildTool = BuildTool.MAVEN;

    @Builder.Default
    private String primaryWorkingDirectory = ".";

    private String primaryBuildCommand;
    private String primaryTestCommand;
    private String primaryInstallCommand;
    private String primaryManifestPath;
    private String primaryLockfilePath;

    @Builder.Default
    private List<RepositoryTargetDTO> targets = new ArrayList<>();

    @Builder.Default
    private List<String> conflictingIndicators = new ArrayList<>();

    private String ambiguityReason;
    private boolean isMonorepo;

    @Builder.Default
    private List<String> detectedManifests = new ArrayList<>();
}

package net.jqube.server.services.repository;

import net.jqube.server.dtos.repository.RepositoryIntelligenceDTO;

import java.io.File;

public interface RepositoryIntelligenceService {

    RepositoryIntelligenceDTO analyzeRepository(File workspaceRoot, String targetFilePathHint, String userPreference);

    RepositoryIntelligenceDTO analyzeWorkspace(String workspaceRootPath, String targetFilePathHint, String userPreference);
}

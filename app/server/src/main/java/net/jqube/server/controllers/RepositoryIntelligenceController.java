package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.repository.RepositoryIntelligenceDTO;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.responses.Response;
import net.jqube.server.services.repository.RepositoryIntelligenceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.io.File;
import java.util.List;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/repositories/intelligence")
@RequiredArgsConstructor
@Tag(name = "Repository Intelligence", description = "Unified repository ecosystem, build system, manifest and package manager detection")
public class RepositoryIntelligenceController {

    private final RepositoryIntelligenceService repositoryIntelligenceService;
    private final ScanJobRepository scanJobRepository;

    @Operation(summary = "Detect repository ecosystem, build tool, manifests and monorepo targets")
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RepositoryIntelligenceDTO>> getIntelligence(
            @RequestParam(required = false) UUID qubeId,
            @RequestParam(required = false) String workspacePath,
            @RequestParam(required = false) String targetFilePath,
            @RequestParam(required = false) String userPreference
    ) {
        File resolvedWorkspace = resolveWorkspace(qubeId, workspacePath);
        RepositoryIntelligenceDTO intelligence = repositoryIntelligenceService.analyzeRepository(
                resolvedWorkspace, targetFilePath, userPreference
        );

        return ResponseEntity.ok(Response.<RepositoryIntelligenceDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(intelligence)
                .message("Repository intelligence analyzed successfully.")
                .build());
    }

    private File resolveWorkspace(UUID qubeId, String explicitPath) {
        if (explicitPath != null && !explicitPath.isBlank()) {
            File f = new File(explicitPath);
            if (f.exists()) return f;
        }

        if (qubeId != null && scanJobRepository != null) {
            List<ScanJob> scans = scanJobRepository.findByQubeIdOrderByCreatedAtDesc(qubeId);
            for (ScanJob scan : scans) {
                File dir = new File("C:/Project/JQube-workspaces/sources", scan.getId().toString());
                if (dir.exists() && dir.isDirectory()) {
                    return dir;
                }
            }
        }

        return new File("C:/Project/JQube-workspaces/sources");
    }
}

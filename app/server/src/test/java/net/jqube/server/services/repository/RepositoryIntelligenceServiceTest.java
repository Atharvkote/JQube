package net.jqube.server.services.repository;

import net.jqube.server.dtos.repository.RepositoryIntelligenceDTO;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryEcosystem;
import net.jqube.server.services.remediation.PackageManagerDetectionService.DetectionStatus;
import net.jqube.server.services.repository.impls.RepositoryIntelligenceServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

class RepositoryIntelligenceServiceTest {

    private RepositoryIntelligenceServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new RepositoryIntelligenceServiceImpl();
    }

    @Test
    void testDetectMaven(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("pom.xml"), "<project><modelVersion>4.0.0</modelVersion></project>");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.JAVA);
        assertThat(dto.getPrimaryBuildTool()).isEqualTo(BuildTool.MAVEN);
        assertThat(dto.getPrimaryBuildCommand()).contains("mvn compile");
        assertThat(dto.getPrimaryTestCommand()).contains("mvn test");
    }

    @Test
    void testDetectGradle(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("build.gradle"), "plugins { id 'java' }");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.JAVA);
        assertThat(dto.getPrimaryBuildTool()).isEqualTo(BuildTool.GRADLE);
        assertThat(dto.getPrimaryBuildCommand()).contains("gradle");
    }

    @Test
    void testDetectNodePnpm(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"my-app\",\"scripts\":{\"build\":\"vite build\"}}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.NODEJS);
        assertThat(dto.getPrimaryBuildTool()).isEqualTo(BuildTool.PNPM);
        assertThat(dto.getPrimaryBuildCommand()).isEqualTo("pnpm run build");
    }

    @Test
    void testDetectPython(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("requirements.txt"), "fastapi==0.100.0\nuvicorn==0.23.0\n");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.PYTHON);
        assertThat(dto.getPrimaryBuildTool()).isEqualTo(BuildTool.PYTHON);
        assertThat(dto.getPrimaryInstallCommand()).contains("pip install");
    }

    @Test
    void testDetectGo(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("go.mod"), "module github.com/jqube/sample\n\ngo 1.21\n");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.GO);
        assertThat(dto.getPrimaryBuildTool()).isEqualTo(BuildTool.GO);
        assertThat(dto.getPrimaryBuildCommand()).isEqualTo("go build ./...");
    }

    @Test
    void testDetectRust(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("Cargo.toml"), "[package]\nname = \"sample\"\nversion = \"0.1.0\"\n");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.RUST);
        assertThat(dto.getPrimaryBuildTool()).isEqualTo(BuildTool.CARGO);
        assertThat(dto.getPrimaryBuildCommand()).isEqualTo("cargo build --release");
    }

    @Test
    void testDetectDotNet(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("Sample.csproj"), "<Project Sdk=\"Microsoft.NET.Sdk\"></Project>");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.DOTNET);
        assertThat(dto.getPrimaryBuildTool()).isEqualTo(BuildTool.DOTNET);
        assertThat(dto.getPrimaryBuildCommand()).isEqualTo("dotnet build");
    }

    @Test
    void testDetectMultiEcosystemMonorepo(@TempDir Path tempDir) throws IOException {
        // Root has pom.xml
        Files.writeString(tempDir.resolve("pom.xml"), "<project></project>");
        // Subdir 'client' has package.json and pnpm-lock.yaml
        Path clientDir = Files.createDirectories(tempDir.resolve("client"));
        Files.writeString(clientDir.resolve("package.json"), "{\"name\":\"client-app\"}");
        Files.writeString(clientDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), "client/package.json", null);

        assertThat(dto.isMonorepo()).isTrue();
        assertThat(dto.getTargets()).hasSize(2);
        // Primary matched client because targetFilePathHint pointed to client/package.json!
        assertThat(dto.getPrimaryWorkingDirectory()).isEqualTo("client");
        assertThat(dto.getPrimaryEcosystem()).isEqualTo(RepositoryEcosystem.NODEJS);
    }

    @Test
    void testConflictingLockfilesInSubdir(@TempDir Path tempDir) throws IOException {
        Path appDir = Files.createDirectories(tempDir.resolve("app"));
        Files.writeString(appDir.resolve("package.json"), "{\"name\":\"app\"}");
        Files.writeString(appDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(appDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        RepositoryIntelligenceDTO dto = service.analyzeRepository(tempDir.toFile(), null, null);

        assertThat(dto.getStatus()).isEqualTo(DetectionStatus.CONFLICT);
        assertThat(dto.getConflictingIndicators()).containsExactlyInAnyOrder("pnpm-lock.yaml", "package-lock.json");
        assertThat(dto.getAmbiguityReason()).contains("Conflicting package-manager lockfiles detected");
    }
}

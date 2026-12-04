package net.jqube.server.services.remediation;

import net.jqube.server.services.remediation.PackageManagerDetectionService.DetectionStatus;
import net.jqube.server.services.remediation.PackageManagerDetectionService.PackageManagerResult;
import net.jqube.server.services.remediation.PackageManagerDetectionService.PackageManagerType;
import net.jqube.server.services.remediation.impls.PackageManagerDetectionServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;

class PackageManagerDetectionServiceTest {

    private PackageManagerDetectionServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new PackageManagerDetectionServiceImpl();
    }

    @Test
    void testSinglePnpmLockfile(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\"}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.PNPM);
        assertThat(res.getLockfilePath()).isEqualTo("pnpm-lock.yaml");
        assertThat(res.getRegenerateCommand()).contains("pnpm", "install", "--lockfile-only");
    }

    @Test
    void testSingleNpmLockfile(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\"}");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.NPM);
        assertThat(res.getLockfilePath()).isEqualTo("package-lock.json");
        assertThat(res.getRegenerateCommand()).contains("npm", "install", "--package-lock-only");
    }

    @Test
    void testSingleYarnLockfile(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\"}");
        Files.writeString(tempDir.resolve("yarn.lock"), "# yarn lockfile v1");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.YARN);
        assertThat(res.getLockfilePath()).isEqualTo("yarn.lock");
    }

    @Test
    void testPackageManagerFieldPriorityOverDualLockfiles(@TempDir Path tempDir) throws IOException {
        // Both pnpm-lock.yaml and package-lock.json exist, but packageManager is set to pnpm
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\",\"packageManager\":\"pnpm@10.18.0\"}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.PNPM);
        assertThat(res.getLockfilePath()).isEqualTo("pnpm-lock.yaml");
        assertThat(res.getResolutionReason()).contains("Authoritative 'packageManager' field");
    }

    @Test
    void testConflictingLockfilesDetectedWithoutManifestIndicator(@TempDir Path tempDir) throws IOException {
        // Both exist, no packageManager field
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\"}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.CONFLICT);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.UNKNOWN);
        assertThat(res.getConflictingLockfiles()).containsExactlyInAnyOrder("pnpm-lock.yaml", "package-lock.json");
        assertThat(res.getResolutionReason()).contains("Conflicting lockfiles detected");
    }

    @Test
    void testConflictResolvedByExplicitUserPreference(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\"}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        PackageManagerResult res = service.detect(tempDir.toFile(), "pnpm");

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.PNPM);
        assertThat(res.getLockfilePath()).isEqualTo("pnpm-lock.yaml");
        assertThat(res.getResolutionReason()).contains("user preference override");
    }

    @Test
    void testWorkspaceConfigPriority(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\"}");
        Files.writeString(tempDir.resolve("pnpm-workspace.yaml"), "packages:\n  - 'app/*'");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.PNPM);
        assertThat(res.getResolutionReason()).contains("workspace configuration");
    }

    @Test
    void testReadmeConventionResolvesDualLockfiles(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\"}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");
        Files.writeString(tempDir.resolve("README.md"), "# Test App\nRun `npm install` and `npm run dev` to start.");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.NPM);
        assertThat(res.getLockfilePath()).isEqualTo("package-lock.json");
        assertThat(res.getResolutionReason()).contains("README.md");
    }

    @Test
    void testManifestScriptsConventionResolvesDualLockfiles(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\",\"scripts\":{\"build\":\"pnpm build\"}}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.PNPM);
        assertThat(res.getLockfilePath()).isEqualTo("pnpm-lock.yaml");
        assertThat(res.getResolutionReason()).contains("convention");
    }

    @Test
    void testManifestPnpmBlockResolvesDualLockfiles(@TempDir Path tempDir) throws IOException {
        Files.writeString(tempDir.resolve("package.json"), "{\"name\":\"test-app\",\"pnpm\":{\"overrides\":{}}}");
        Files.writeString(tempDir.resolve("pnpm-lock.yaml"), "lockfileVersion: '9.0'");
        Files.writeString(tempDir.resolve("package-lock.json"), "{\"lockfileVersion\":3}");

        PackageManagerResult res = service.detect(tempDir.toFile(), null);

        assertThat(res.getStatus()).isEqualTo(DetectionStatus.RESOLVED);
        assertThat(res.getPackageManager()).isEqualTo(PackageManagerType.PNPM);
        assertThat(res.getLockfilePath()).isEqualTo("pnpm-lock.yaml");
        assertThat(res.getResolutionReason()).contains("convention");
    }
}

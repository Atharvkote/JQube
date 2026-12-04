package net.jqube.server.services.repository.impls;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.repository.RepositoryIntelligenceDTO;
import net.jqube.server.dtos.repository.RepositoryTargetDTO;
import net.jqube.server.enums.BuildTool;
import net.jqube.server.enums.RepositoryEcosystem;
import net.jqube.server.services.remediation.PackageManagerDetectionService.DetectionStatus;
import net.jqube.server.services.repository.RepositoryIntelligenceService;
import org.springframework.stereotype.Service;

import java.io.File;
import java.nio.file.Files;
import java.util.*;

@Slf4j
@Service
public class RepositoryIntelligenceServiceImpl implements RepositoryIntelligenceService {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private static final Set<String> IGNORED_DIRS = Set.of(
            "node_modules", ".git", ".idea", "target", "build", "dist", ".venv",
            "venv", "bin", "obj", ".next", ".gradle", ".cargo", "vendor"
    );

    @Override
    public RepositoryIntelligenceDTO analyzeWorkspace(String workspaceRootPath, String targetFilePathHint, String userPreference) {
        if (workspaceRootPath == null || workspaceRootPath.isBlank()) {
            return RepositoryIntelligenceDTO.builder()
                    .status(DetectionStatus.NOT_FOUND)
                    .ambiguityReason("Workspace root path is not provided")
                    .build();
        }
        return analyzeRepository(new File(workspaceRootPath), targetFilePathHint, userPreference);
    }

    @Override
    public RepositoryIntelligenceDTO analyzeRepository(File workspaceRoot, String targetFilePathHint, String userPreference) {
        if (workspaceRoot == null || !workspaceRoot.exists()) {
            return RepositoryIntelligenceDTO.builder()
                    .status(DetectionStatus.NOT_FOUND)
                    .ambiguityReason("Workspace directory does not exist: " + (workspaceRoot != null ? workspaceRoot.getPath() : "null"))
                    .build();
        }

        List<RepositoryTargetDTO> targets = new ArrayList<>();
        List<String> detectedManifests = new ArrayList<>();
        List<String> conflicts = new ArrayList<>();

        // Discover targets at root and up to 2 sub-levels
        discoverTargets(workspaceRoot, workspaceRoot, 0, targets, detectedManifests);

        if (targets.isEmpty()) {
            return RepositoryIntelligenceDTO.builder()
                    .status(DetectionStatus.NOT_FOUND)
                    .primaryEcosystem(RepositoryEcosystem.UNKNOWN)
                    .primaryBuildTool(BuildTool.MAVEN)
                    .primaryWorkingDirectory(".")
                    .ambiguityReason("No recognized build manifest detected in repository")
                    .build();
        }

        // Check for conflicting lockfiles in Node.js targets
        for (RepositoryTargetDTO target : targets) {
            if (target.getEcosystem() == RepositoryEcosystem.NODEJS) {
                File dir = target.getPath().equals(".") ? workspaceRoot : new File(workspaceRoot, target.getPath());
                List<String> foundLockfiles = new ArrayList<>();
                if (new File(dir, "package-lock.json").exists()) foundLockfiles.add("package-lock.json");
                if (new File(dir, "pnpm-lock.yaml").exists()) foundLockfiles.add("pnpm-lock.yaml");
                if (new File(dir, "yarn.lock").exists()) foundLockfiles.add("yarn.lock");

                boolean hasAuthoritativePm = hasAuthoritativePackageManagerField(dir);
                if (foundLockfiles.size() > 1 && !hasAuthoritativePm && (userPreference == null || userPreference.isBlank())) {
                    conflicts.addAll(foundLockfiles);
                }
            }
        }

        // Determine primary target
        RepositoryTargetDTO primary = selectPrimaryTarget(targets, workspaceRoot, targetFilePathHint);
        for (RepositoryTargetDTO t : targets) {
            t.setPrimary(t == primary);
        }

        DetectionStatus status = conflicts.isEmpty() ? DetectionStatus.RESOLVED : DetectionStatus.CONFLICT;
        String ambiguityReason = conflicts.isEmpty()
                ? null
                : "Conflicting package-manager lockfiles detected: " + String.join(", ", conflicts) +
                  ". Explicit package manager selection required to prevent lockfile drift.";

        boolean isMonorepo = targets.size() > 1;

        return RepositoryIntelligenceDTO.builder()
                .status(status)
                .primaryEcosystem(primary != null ? primary.getEcosystem() : RepositoryEcosystem.UNKNOWN)
                .primaryBuildTool(primary != null ? primary.getBuildTool() : BuildTool.MAVEN)
                .primaryWorkingDirectory(primary != null ? primary.getPath() : ".")
                .primaryBuildCommand(primary != null ? primary.getSuggestedBuildCommand() : "mvn compile -DskipTests -B")
                .primaryTestCommand(primary != null ? primary.getSuggestedTestCommand() : "mvn test -B")
                .primaryInstallCommand(primary != null ? primary.getSuggestedInstallCommand() : "")
                .primaryManifestPath(primary != null ? primary.getManifestFile() : "")
                .primaryLockfilePath(primary != null ? primary.getLockfile() : "")
                .targets(targets)
                .conflictingIndicators(conflicts)
                .ambiguityReason(ambiguityReason)
                .isMonorepo(isMonorepo)
                .detectedManifests(detectedManifests)
                .build();
    }

    private void discoverTargets(File currentDir, File rootDir, int depth, List<RepositoryTargetDTO> targets, List<String> manifests) {
        if (depth > 2 || currentDir == null || !currentDir.exists() || !currentDir.isDirectory()) {
            return;
        }

        String relPath = rootDir.equals(currentDir)
                ? "."
                : rootDir.toPath().relativize(currentDir.toPath()).toString().replace('\\', '/');

        // 1. Maven
        File pom = new File(currentDir, "pom.xml");
        if (pom.exists() && pom.isFile()) {
            manifests.add(relPath.equals(".") ? "pom.xml" : relPath + "/pom.xml");
            targets.add(RepositoryTargetDTO.builder()
                    .name(relPath.equals(".") ? "Root (Maven)" : relPath + " (Maven)")
                    .path(relPath)
                    .ecosystem(RepositoryEcosystem.JAVA)
                    .buildTool(BuildTool.MAVEN)
                    .manifestFile(relPath.equals(".") ? "pom.xml" : relPath + "/pom.xml")
                    .lockfile(null)
                    .suggestedInstallCommand("mvn dependency:resolve")
                    .suggestedBuildCommand("mvn compile -DskipTests -B")
                    .suggestedTestCommand("mvn test -B")
                    .build());
        }

        // 2. Gradle
        File gradle = new File(currentDir, "build.gradle");
        File gradleKts = new File(currentDir, "build.gradle.kts");
        if ((gradle.exists() && gradle.isFile()) || (gradleKts.exists() && gradleKts.isFile())) {
            String gFile = gradle.exists() ? "build.gradle" : "build.gradle.kts";
            manifests.add(relPath.equals(".") ? gFile : relPath + "/" + gFile);
            String gradlew = new File(currentDir, "gradlew").exists() || new File(rootDir, "gradlew").exists() ? "./gradlew" : "gradle";
            targets.add(RepositoryTargetDTO.builder()
                    .name(relPath.equals(".") ? "Root (Gradle)" : relPath + " (Gradle)")
                    .path(relPath)
                    .ecosystem(RepositoryEcosystem.JAVA)
                    .buildTool(BuildTool.GRADLE)
                    .manifestFile(relPath.equals(".") ? gFile : relPath + "/" + gFile)
                    .lockfile(null)
                    .suggestedInstallCommand(gradlew + " dependencies")
                    .suggestedBuildCommand(gradlew + " classes -x test")
                    .suggestedTestCommand(gradlew + " test")
                    .build());
        }

        // 3. Node.js
        File pkgJson = new File(currentDir, "package.json");
        if (pkgJson.exists() && pkgJson.isFile()) {
            manifests.add(relPath.equals(".") ? "package.json" : relPath + "/package.json");
            BuildTool nodePm = resolveNodePackageManager(currentDir, rootDir);
            String lockfileName = nodePm == BuildTool.PNPM ? "pnpm-lock.yaml" : (nodePm == BuildTool.YARN ? "yarn.lock" : "package-lock.json");
            String lockfilePath = new File(currentDir, lockfileName).exists()
                    ? (relPath.equals(".") ? lockfileName : relPath + "/" + lockfileName)
                    : null;

            boolean hasBuildScript = hasScript(pkgJson, "build");
            boolean hasTestScript = hasScript(pkgJson, "test");
            String pmCmd = nodePm == BuildTool.PNPM ? "pnpm" : (nodePm == BuildTool.YARN ? "yarn" : "npm");

            String installCmd = nodePm == BuildTool.PNPM ? "pnpm install --frozen-lockfile" : (nodePm == BuildTool.YARN ? "yarn install --immutable" : "npm ci");
            String buildCmd = hasBuildScript ? pmCmd + " run build" : (new File(currentDir, "tsconfig.json").exists() ? "npx tsc --noEmit" : pmCmd + " run build");
            String testCmd = hasTestScript ? pmCmd + " test" : "npm test";

            targets.add(RepositoryTargetDTO.builder()
                    .name(relPath.equals(".") ? "Root (" + pmCmd.toUpperCase() + ")" : relPath + " (" + pmCmd.toUpperCase() + ")")
                    .path(relPath)
                    .ecosystem(RepositoryEcosystem.NODEJS)
                    .buildTool(nodePm)
                    .manifestFile(relPath.equals(".") ? "package.json" : relPath + "/package.json")
                    .lockfile(lockfilePath)
                    .suggestedInstallCommand(installCmd)
                    .suggestedBuildCommand(buildCmd)
                    .suggestedTestCommand(testCmd)
                    .build());
        }

        // 4. Python
        File reqs = new File(currentDir, "requirements.txt");
        File pyproj = new File(currentDir, "pyproject.toml");
        File pipfile = new File(currentDir, "Pipfile");
        if (reqs.exists() || pyproj.exists() || pipfile.exists()) {
            String mFile = pyproj.exists() ? "pyproject.toml" : (reqs.exists() ? "requirements.txt" : "Pipfile");
            manifests.add(relPath.equals(".") ? mFile : relPath + "/" + mFile);
            boolean isPoetry = new File(currentDir, "poetry.lock").exists();
            String installCmd = isPoetry ? "poetry install" : (pipfile.exists() ? "pipenv install" : "pip install -r requirements.txt");
            String buildCmd = isPoetry ? "poetry check" : "python -m compileall .";
            String testCmd = isPoetry ? "poetry run pytest" : "pytest";

            targets.add(RepositoryTargetDTO.builder()
                    .name(relPath.equals(".") ? "Root (Python)" : relPath + " (Python)")
                    .path(relPath)
                    .ecosystem(RepositoryEcosystem.PYTHON)
                    .buildTool(BuildTool.PYTHON)
                    .manifestFile(relPath.equals(".") ? mFile : relPath + "/" + mFile)
                    .lockfile(isPoetry ? (relPath.equals(".") ? "poetry.lock" : relPath + "/poetry.lock") : null)
                    .suggestedInstallCommand(installCmd)
                    .suggestedBuildCommand(buildCmd)
                    .suggestedTestCommand(testCmd)
                    .build());
        }

        // 5. Go
        File goMod = new File(currentDir, "go.mod");
        if (goMod.exists() && goMod.isFile()) {
            manifests.add(relPath.equals(".") ? "go.mod" : relPath + "/go.mod");
            targets.add(RepositoryTargetDTO.builder()
                    .name(relPath.equals(".") ? "Root (Go)" : relPath + " (Go)")
                    .path(relPath)
                    .ecosystem(RepositoryEcosystem.GO)
                    .buildTool(BuildTool.GO)
                    .manifestFile(relPath.equals(".") ? "go.mod" : relPath + "/go.mod")
                    .lockfile(new File(currentDir, "go.sum").exists() ? (relPath.equals(".") ? "go.sum" : relPath + "/go.sum") : null)
                    .suggestedInstallCommand("go mod download")
                    .suggestedBuildCommand("go build ./...")
                    .suggestedTestCommand("go test ./...")
                    .build());
        }

        // 6. Rust
        File cargo = new File(currentDir, "Cargo.toml");
        if (cargo.exists() && cargo.isFile()) {
            manifests.add(relPath.equals(".") ? "Cargo.toml" : relPath + "/Cargo.toml");
            targets.add(RepositoryTargetDTO.builder()
                    .name(relPath.equals(".") ? "Root (Rust)" : relPath + " (Rust)")
                    .path(relPath)
                    .ecosystem(RepositoryEcosystem.RUST)
                    .buildTool(BuildTool.CARGO)
                    .manifestFile(relPath.equals(".") ? "Cargo.toml" : relPath + "/Cargo.toml")
                    .lockfile(new File(currentDir, "Cargo.lock").exists() ? (relPath.equals(".") ? "Cargo.lock" : relPath + "/Cargo.lock") : null)
                    .suggestedInstallCommand("cargo fetch")
                    .suggestedBuildCommand("cargo build --release")
                    .suggestedTestCommand("cargo test")
                    .build());
        }

        // 7. .NET
        File[] csprojFiles = currentDir.listFiles((dir, name) -> name.endsWith(".csproj"));
        if ((csprojFiles != null && csprojFiles.length > 0) || new File(currentDir, "Directory.Packages.props").exists()) {
            String mFile = (csprojFiles != null && csprojFiles.length > 0) ? csprojFiles[0].getName() : "Directory.Packages.props";
            manifests.add(relPath.equals(".") ? mFile : relPath + "/" + mFile);
            targets.add(RepositoryTargetDTO.builder()
                    .name(relPath.equals(".") ? "Root (.NET)" : relPath + " (.NET)")
                    .path(relPath)
                    .ecosystem(RepositoryEcosystem.DOTNET)
                    .buildTool(BuildTool.DOTNET)
                    .manifestFile(relPath.equals(".") ? mFile : relPath + "/" + mFile)
                    .lockfile(null)
                    .suggestedInstallCommand("dotnet restore")
                    .suggestedBuildCommand("dotnet build")
                    .suggestedTestCommand("dotnet test")
                    .build());
        }

        // 8. Dockerfile (only if no language target found at root, or as auxiliary)
        File dockerfile = new File(currentDir, "Dockerfile");
        if (dockerfile.exists() && targets.isEmpty() && relPath.equals(".")) {
            manifests.add("Dockerfile");
            targets.add(RepositoryTargetDTO.builder()
                    .name("Docker Image")
                    .path(".")
                    .ecosystem(RepositoryEcosystem.DOCKER)
                    .buildTool(BuildTool.DOCKER)
                    .manifestFile("Dockerfile")
                    .lockfile(null)
                    .suggestedInstallCommand("")
                    .suggestedBuildCommand("docker build -t app:latest .")
                    .suggestedTestCommand("docker run --rm app:latest test")
                    .build());
        }

        // Recurse into subdirectories
        File[] subdirs = currentDir.listFiles(File::isDirectory);
        if (subdirs != null) {
            for (File sub : subdirs) {
                if (!IGNORED_DIRS.contains(sub.getName().toLowerCase()) && !sub.getName().startsWith(".")) {
                    discoverTargets(sub, rootDir, depth + 1, targets, manifests);
                }
            }
        }
    }

    private BuildTool resolveNodePackageManager(File projectDir, File rootDir) {
        File pkgJson = new File(projectDir, "package.json");
        if (pkgJson.exists()) {
            try {
                JsonNode root = objectMapper.readTree(pkgJson);
                if (root.has("packageManager")) {
                    String pmText = root.get("packageManager").asText("").toLowerCase(Locale.ROOT);
                    if (pmText.contains("pnpm")) return BuildTool.PNPM;
                    if (pmText.contains("yarn")) return BuildTool.YARN;
                    if (pmText.contains("npm")) return BuildTool.NPM;
                }
            } catch (Exception ignored) {}
        }

        // Workspace files
        if (new File(projectDir, "pnpm-workspace.yaml").exists() || new File(rootDir, "pnpm-workspace.yaml").exists()) {
            return BuildTool.PNPM;
        }
        if (new File(projectDir, ".yarnrc").exists() || new File(projectDir, ".yarnrc.yml").exists() ||
            new File(rootDir, ".yarnrc").exists() || new File(rootDir, ".yarnrc.yml").exists()) {
            return BuildTool.YARN;
        }

        // Lockfiles
        if (new File(projectDir, "pnpm-lock.yaml").exists() || new File(rootDir, "pnpm-lock.yaml").exists()) {
            return BuildTool.PNPM;
        }
        if (new File(projectDir, "yarn.lock").exists() || new File(rootDir, "yarn.lock").exists()) {
            return BuildTool.YARN;
        }

        return BuildTool.NPM;
    }

    private boolean hasAuthoritativePackageManagerField(File projectDir) {
        File pkgJson = new File(projectDir, "package.json");
        if (!pkgJson.exists()) return false;
        try {
            JsonNode root = objectMapper.readTree(pkgJson);
            return root.has("packageManager");
        } catch (Exception e) {
            return false;
        }
    }

    private boolean hasScript(File pkgJson, String scriptName) {
        if (!pkgJson.exists()) return false;
        try {
            JsonNode root = objectMapper.readTree(pkgJson);
            return root.has("scripts") && root.get("scripts").has(scriptName);
        } catch (Exception e) {
            return false;
        }
    }

    private RepositoryTargetDTO selectPrimaryTarget(List<RepositoryTargetDTO> targets, File workspaceRoot, String targetFilePathHint) {
        if (targets.isEmpty()) return null;

        // 1. If target file path hint matches a specific target
        if (targetFilePathHint != null && !targetFilePathHint.isBlank()) {
            String normHint = targetFilePathHint.replace('\\', '/');
            for (RepositoryTargetDTO t : targets) {
                if (!t.getPath().equals(".") && normHint.startsWith(t.getPath() + "/")) {
                    return t;
                }
                if (normHint.equals(t.getManifestFile()) || normHint.equals(t.getLockfile())) {
                    return t;
                }
            }
        }

        // 2. Target at root
        for (RepositoryTargetDTO t : targets) {
            if (t.getPath().equals(".")) {
                return t;
            }
        }

        // 3. Fallback to first target
        return targets.get(0);
    }
}

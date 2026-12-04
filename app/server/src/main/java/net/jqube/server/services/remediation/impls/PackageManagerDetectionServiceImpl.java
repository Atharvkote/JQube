package net.jqube.server.services.remediation.impls;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.services.remediation.PackageManagerDetectionService;
import org.springframework.stereotype.Service;

import java.io.File;
import java.nio.file.Files;
import java.util.*;

@Slf4j
@Service
public class PackageManagerDetectionServiceImpl implements PackageManagerDetectionService {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private static final Map<String, PackageManagerType> LOCKFILE_MAP = Map.of(
            "pnpm-lock.yaml", PackageManagerType.PNPM,
            "yarn.lock", PackageManagerType.YARN,
            "package-lock.json", PackageManagerType.NPM
    );

    @Override
    public PackageManagerResult detect(File projectDir, String userPreference) {
        if (projectDir == null || !projectDir.exists()) {
            return PackageManagerResult.builder()
                    .status(DetectionStatus.NOT_FOUND)
                    .packageManager(PackageManagerType.UNKNOWN)
                    .resolutionReason("Directory does not exist")
                    .conflictingLockfiles(Collections.emptyList())
                    .build();
        }

        File manifestFile = findPackageJson(projectDir);
        File rootDir = manifestFile != null ? manifestFile.getParentFile() : projectDir;

        // 1. Authoritative check: packageManager field in package.json
        PackageManagerType pjPm = null;
        if (manifestFile != null && manifestFile.exists()) {
            try {
                JsonNode root = objectMapper.readTree(manifestFile);
                if (root.has("packageManager")) {
                    String pmText = root.get("packageManager").asText("").toLowerCase(Locale.ROOT);
                    if (pmText.contains("pnpm")) {
                        pjPm = PackageManagerType.PNPM;
                    } else if (pmText.contains("yarn")) {
                        pjPm = PackageManagerType.YARN;
                    } else if (pmText.contains("npm")) {
                        pjPm = PackageManagerType.NPM;
                    }
                }
            } catch (Exception ex) {
                log.warn("Failed to parse package.json at {}: {}", manifestFile.getAbsolutePath(), ex.getMessage());
            }
        }

        // 2. Discover existing lockfiles
        Map<String, PackageManagerType> foundLockfiles = new LinkedHashMap<>();
        for (Map.Entry<String, PackageManagerType> entry : LOCKFILE_MAP.entrySet()) {
            File lockfile = new File(rootDir, entry.getKey());
            if (lockfile.exists() && lockfile.isFile()) {
                foundLockfiles.put(entry.getKey(), entry.getValue());
            }
        }

        // 3. Check workspace config indicators
        PackageManagerType wsPm = null;
        if (new File(rootDir, "pnpm-workspace.yaml").exists() || new File(projectDir, "pnpm-workspace.yaml").exists()) {
            wsPm = PackageManagerType.PNPM;
        } else if (new File(rootDir, ".yarnrc").exists() || new File(rootDir, ".yarnrc.yml").exists() ||
                new File(projectDir, ".yarnrc").exists() || new File(projectDir, ".yarnrc.yml").exists()) {
            wsPm = PackageManagerType.YARN;
        }

        // 4. Check manifest conventions (pnpm config, resolutions, engines, scripts)
        PackageManagerType convPm = null;
        String convReason = null;
        if (manifestFile != null && manifestFile.exists()) {
            try {
                JsonNode root = objectMapper.readTree(manifestFile);
                if (root.has("pnpm")) {
                    convPm = PackageManagerType.PNPM;
                    convReason = "Manifest contains authoritative 'pnpm' configuration block.";
                } else if (root.has("resolutions") && !root.has("overrides")) {
                    convPm = PackageManagerType.YARN;
                    convReason = "Manifest contains 'resolutions' dependency configuration block.";
                } else if (root.has("engines")) {
                    JsonNode engines = root.get("engines");
                    if (engines.has("pnpm")) {
                        convPm = PackageManagerType.PNPM;
                        convReason = "Manifest 'engines' field designates pnpm.";
                    } else if (engines.has("npm") && !engines.has("pnpm") && !engines.has("yarn")) {
                        convPm = PackageManagerType.NPM;
                        convReason = "Manifest 'engines' field designates npm.";
                    } else if (engines.has("yarn")) {
                        convPm = PackageManagerType.YARN;
                        convReason = "Manifest 'engines' field designates yarn.";
                    }
                }

                if (convPm == null && root.has("scripts")) {
                    String scriptText = root.get("scripts").toString().toLowerCase(Locale.ROOT);
                    if (scriptText.contains("pnpm ") || scriptText.contains("only-allow pnpm")) {
                        convPm = PackageManagerType.PNPM;
                        convReason = "Repository build scripts explicitly execute pnpm.";
                    } else if (scriptText.contains("yarn ") || scriptText.contains("only-allow yarn")) {
                        convPm = PackageManagerType.YARN;
                        convReason = "Repository build scripts explicitly execute yarn.";
                    }
                }
            } catch (Exception ignored) {}
        }

        // 5. Check README.md instructions convention (checking projectDir, rootDir, and parent directories up to workspace root)
        if (convPm == null) {
            List<File> readmeCandidates = new ArrayList<>();
            readmeCandidates.add(new File(projectDir, "README.md"));
            readmeCandidates.add(new File(projectDir, "readme.md"));
            readmeCandidates.add(new File(rootDir, "README.md"));
            readmeCandidates.add(new File(rootDir, "readme.md"));

            File cur = rootDir.getParentFile();
            while (cur != null && cur.exists()) {
                readmeCandidates.add(new File(cur, "README.md"));
                readmeCandidates.add(new File(cur, "readme.md"));
                if (new File(cur, ".git").exists()) break;
                cur = cur.getParentFile();
            }

            for (File rFile : readmeCandidates) {
                if (rFile.exists() && rFile.isFile()) {
                    try {
                        String rText = Files.readString(rFile.toPath()).toLowerCase(Locale.ROOT);
                        boolean hasPnpm = rText.contains("pnpm install") || rText.contains("pnpm i") || rText.contains("pnpm run");
                        boolean hasNpm = rText.contains("npm install") || rText.contains("npm i") || rText.contains("npm run");
                        boolean hasYarn = rText.contains("yarn install") || rText.contains("yarn add");
                        if (hasPnpm && !hasNpm && !hasYarn) {
                            convPm = PackageManagerType.PNPM;
                            convReason = "Repository documentation (" + rFile.getName() + ") designates pnpm workflow.";
                            break;
                        } else if (hasNpm && !hasPnpm && !hasYarn) {
                            convPm = PackageManagerType.NPM;
                            convReason = "Repository documentation (" + rFile.getName() + ") designates npm workflow.";
                            break;
                        } else if (hasYarn && !hasPnpm && !hasNpm) {
                            convPm = PackageManagerType.YARN;
                            convReason = "Repository documentation (" + rFile.getName() + ") designates yarn workflow.";
                            break;
                        }
                    } catch (Exception ignored) {}
                }
            }
        }

        // 6. Handle user preference
        PackageManagerType prefPm = null;
        if (userPreference != null && !userPreference.isBlank()) {
            String pLower = userPreference.toLowerCase(Locale.ROOT);
            if (pLower.contains("pnpm")) prefPm = PackageManagerType.PNPM;
            else if (pLower.contains("yarn")) prefPm = PackageManagerType.YARN;
            else if (pLower.contains("npm")) prefPm = PackageManagerType.NPM;
        }

        String relManifest = manifestFile != null ? manifestFile.getName() : null;

        // Rule A: Explicit packageManager field in package.json
        if (pjPm != null) {
            String lockfile = getLockfileNameForPm(pjPm, foundLockfiles);
            return buildResult(DetectionStatus.RESOLVED, pjPm, relManifest, lockfile,
                    new ArrayList<>(foundLockfiles.keySet()),
                    "Authoritative 'packageManager' field in package.json specifies " + pjPm.name().toLowerCase(Locale.ROOT) + ".");
        }

        // Rule B: Explicit user preference override
        if (prefPm != null) {
            String lockfile = getLockfileNameForPm(prefPm, foundLockfiles);
            return buildResult(DetectionStatus.RESOLVED, prefPm, relManifest, lockfile,
                    new ArrayList<>(foundLockfiles.keySet()),
                    "Resolved to " + prefPm.name().toLowerCase(Locale.ROOT) + " via explicit user preference override.");
        }

        // Rule C: Workspace config
        if (wsPm != null) {
            String lockfile = getLockfileNameForPm(wsPm, foundLockfiles);
            return buildResult(DetectionStatus.RESOLVED, wsPm, relManifest, lockfile,
                    new ArrayList<>(foundLockfiles.keySet()),
                    "Detected workspace configuration designating " + wsPm.name().toLowerCase(Locale.ROOT) + ".");
        }

        // Rule D: Repository Conventions (package.json fields, scripts, documentation)
        if (convPm != null && foundLockfiles.containsValue(convPm)) {
            String lockfile = getLockfileNameForPm(convPm, foundLockfiles);
            return buildResult(DetectionStatus.RESOLVED, convPm, relManifest, lockfile,
                    new ArrayList<>(foundLockfiles.keySet()),
                    "Resolved via repository convention: " + convReason);
        }

        // Rule E: Lockfile presence evaluation & Conflict Detection
        Set<PackageManagerType> uniquePms = new HashSet<>(foundLockfiles.values());
        if (uniquePms.size() == 1) {
            PackageManagerType detected = uniquePms.iterator().next();
            String lockfile = foundLockfiles.keySet().iterator().next();
            return buildResult(DetectionStatus.RESOLVED, detected, relManifest, lockfile,
                    Collections.emptyList(),
                    "Single lockfile (" + lockfile + ") uniquely identifies " + detected.name().toLowerCase(Locale.ROOT) + ".");
        } else if (uniquePms.size() > 1) {
            // Multiple conflicting lockfiles detected!
            return PackageManagerResult.builder()
                    .status(DetectionStatus.CONFLICT)
                    .packageManager(PackageManagerType.UNKNOWN)
                    .manifestPath(relManifest)
                    .lockfilePath(null)
                    .conflictingLockfiles(new ArrayList<>(foundLockfiles.keySet()))
                    .resolutionReason("Conflicting lockfiles detected: " + String.join(", ", foundLockfiles.keySet()) +
                            ". Explicit package manager selection required to prevent lockfile drift.")
                    .build();
        }

        // Rule E: No lockfiles, but package.json exists -> default to NPM
        if (manifestFile != null && manifestFile.exists()) {
            return buildResult(DetectionStatus.RESOLVED, PackageManagerType.NPM, relManifest, "package-lock.json",
                    Collections.emptyList(),
                    "No existing lockfile found; defaulting to standard npm for Node.js project.");
        }

        return PackageManagerResult.builder()
                .status(DetectionStatus.NOT_FOUND)
                .packageManager(PackageManagerType.UNKNOWN)
                .conflictingLockfiles(Collections.emptyList())
                .resolutionReason("No Node.js manifests or lockfiles detected.")
                .build();
    }

    @Override
    public PackageManagerResult detectFromWorkspace(String workspaceRoot, String targetFilePath, String userPreference) {
        if (workspaceRoot == null || workspaceRoot.isBlank()) {
            return PackageManagerResult.builder()
                    .status(DetectionStatus.NOT_FOUND)
                    .packageManager(PackageManagerType.UNKNOWN)
                    .conflictingLockfiles(Collections.emptyList())
                    .resolutionReason("Workspace root is empty")
                    .build();
        }

        File baseDir = new File(workspaceRoot);
        String effectivePref = userPreference;
        if (targetFilePath != null && !targetFilePath.isBlank()) {
            String tf = targetFilePath.toLowerCase(Locale.ROOT).replace('\\', '/');
            if (effectivePref == null || effectivePref.isBlank()) {
                if (tf.endsWith("package-lock.json")) {
                    effectivePref = "npm";
                } else if (tf.endsWith("pnpm-lock.yaml")) {
                    effectivePref = "pnpm";
                } else if (tf.endsWith("yarn.lock")) {
                    effectivePref = "yarn";
                }
            }
            File targetFile = new File(baseDir, targetFilePath);
            if (targetFile.exists()) {
                File candidateDir = targetFile.isDirectory() ? targetFile : targetFile.getParentFile();
                PackageManagerResult res = detect(candidateDir, effectivePref);
                if (res.getStatus() != DetectionStatus.NOT_FOUND) {
                    return res;
                }
            }
        }

        return detect(baseDir, effectivePref);
    }

    private File findPackageJson(File startDir) {
        File direct = new File(startDir, "package.json");
        if (direct.exists() && direct.isFile()) return direct;

        File appSub = new File(startDir, "app/package.json");
        if (appSub.exists() && appSub.isFile()) return appSub;

        File clientSub = new File(startDir, "client/package.json");
        if (clientSub.exists() && clientSub.isFile()) return clientSub;

        return null;
    }

    private String getLockfileNameForPm(PackageManagerType pm, Map<String, PackageManagerType> found) {
        for (Map.Entry<String, PackageManagerType> e : found.entrySet()) {
            if (e.getValue() == pm) return e.getKey();
        }
        return switch (pm) {
            case PNPM -> "pnpm-lock.yaml";
            case YARN -> "yarn.lock";
            case NPM -> "package-lock.json";
            default -> "package-lock.json";
        };
    }

    private PackageManagerResult buildResult(
            DetectionStatus status,
            PackageManagerType pm,
            String manifestPath,
            String lockfilePath,
            List<String> conflicts,
            String reason
    ) {
        List<String> regenCmd = switch (pm) {
            case PNPM -> List.of("pnpm", "install", "--lockfile-only");
            case YARN -> List.of("yarn", "install", "--mode", "update-lockfile");
            case NPM -> List.of("npm", "install", "--package-lock-only");
            default -> Collections.emptyList();
        };

        List<String> frozenCmd = switch (pm) {
            case PNPM -> List.of("pnpm", "install", "--frozen-lockfile");
            case YARN -> List.of("yarn", "install", "--immutable");
            case NPM -> List.of("npm", "ci");
            default -> Collections.emptyList();
        };

        return PackageManagerResult.builder()
                .status(status)
                .packageManager(pm)
                .manifestPath(manifestPath)
                .lockfilePath(lockfilePath)
                .conflictingLockfiles(conflicts)
                .resolutionReason(reason)
                .regenerateCommand(regenCmd)
                .frozenInstallCommand(frozenCmd)
                .build();
    }
}

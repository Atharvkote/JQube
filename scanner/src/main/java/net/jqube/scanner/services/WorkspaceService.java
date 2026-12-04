package net.jqube.scanner.services;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.exceptions.WorkspaceException;
import org.apache.commons.io.FileUtils;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkspaceService {

    private final ScannerProperties properties;

    private static final Pattern VALID_SHA_PATTERN = Pattern.compile("^[a-fA-F0-9]{40,64}$");
    private static final String ZERO_SHA = "0000000000000000000000000000000000000000";

    public WorkspaceContext prepareWorkspace(UUID jobId, UUID qubeId, String repoUrl, String branch, String commitSha) {
        if (jobId == null) {
            throw new WorkspaceException("Job ID cannot be null");
        }

        validateRepositoryUrl(repoUrl);

        File rootDir = new File(properties.getScanner().getWorkspace().getRootDir());
        File sourcesBase = new File(properties.getScanner().getWorkspace().getSourcesDir());
        File reportsBase = new File(properties.getScanner().getWorkspace().getReportsDir());

        File sourcesDir = new File(sourcesBase, jobId.toString());
        File reportsDir = new File(reportsBase, jobId.toString());

        // Path traversal checks
        verifyDirectorySafety(sourcesBase, sourcesDir);
        verifyDirectorySafety(reportsBase, reportsDir);

        try {
            if (sourcesDir.exists()) {
                boolean deleted = tryDeleteDirectoryWithRetries(sourcesDir, 3);
                if (!deleted) {
                    // Fallback on Windows when an orphaned pack/AV handle locks an aborted attempt directory
                    File staleTarget = new File(sourcesBase, jobId + "-stale-" + System.currentTimeMillis());
                    verifyDirectorySafety(sourcesBase, staleTarget);
                    if (sourcesDir.renameTo(staleTarget)) {
                        log.warn("Moved locked workspace {} aside to {} for async cleanup", sourcesDir.getName(), staleTarget.getName());
                        FileUtils.deleteQuietly(staleTarget);
                    } else {
                        sourcesDir = new File(sourcesBase, jobId + "-retry-" + System.currentTimeMillis());
                        verifyDirectorySafety(sourcesBase, sourcesDir);
                        log.warn("Locked stale workspace {}; isolating retry inside {}", jobId, sourcesDir.getName());
                    }
                }
            }
            if (!sourcesDir.exists() && !sourcesDir.mkdirs()) {
                throw new WorkspaceException("Failed to create sources directory: " + sourcesDir.getAbsolutePath());
            }

            if (!reportsDir.exists() && !reportsDir.mkdirs()) {
                throw new WorkspaceException("Failed to create reports directory: " + reportsDir.getAbsolutePath());
            }
        } catch (Exception e) {
            if (e instanceof WorkspaceException) {
                throw (WorkspaceException) e;
            }
            throw new WorkspaceException("Failed to initialize workspace directories for job " + jobId + ": " + e.getMessage(), e);
        }

        // Clone repository
        cloneRepository(sourcesDir, repoUrl, branch, commitSha);

        // Checkout requested commit or resolve HEAD
        String resolvedSha = checkoutCommit(sourcesDir, commitSha, branch);

        log.info("Workspace ready for jobId={}: sources={}, reports={}, commit={}",
                jobId, sourcesDir.getAbsolutePath(), reportsDir.getAbsolutePath(), resolvedSha);

        return WorkspaceContext.builder()
                .jobId(jobId)
                .qubeId(qubeId)
                .sourcesDir(sourcesDir)
                .reportsDir(reportsDir)
                .resolvedCommitSha(resolvedSha)
                .build();
    }

    public void validateRepositoryUrl(String repoUrl) {
        if (repoUrl == null || repoUrl.isBlank()) {
            throw new WorkspaceException("Repository URL cannot be null or empty");
        }

        String trimmed = repoUrl.trim();

        // Check if local path is allowed in dev
        if (properties.getScanner().getSecurity().isAllowLocalRepoPath()) {
            File localPath = new File(trimmed);
            if (localPath.exists() && localPath.isDirectory()) {
                log.info("Using verified local repository path: {}", trimmed);
                return;
            }
        }

        // Must be http or https URI
        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (Exception e) {
            throw new WorkspaceException("Malformed repository URI: " + trimmed);
        }

        String scheme = uri.getScheme();
        if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
            throw new WorkspaceException("Unsupported repository scheme. Only HTTP and HTTPS are permitted: " + scheme);
        }

        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new WorkspaceException("Repository URL host cannot be empty");
        }

        // SSRF protection: Check allowed hosts or private addresses
        List<String> allowedHosts = properties.getScanner().getSecurity().getAllowedGitHosts();
        boolean isExplicitlyAllowed = allowedHosts.stream().anyMatch(h -> host.equalsIgnoreCase(h) || host.endsWith("." + h));

        if (!isExplicitlyAllowed) {
            // Verify host is not loopback or private IP
            try {
                InetAddress address = InetAddress.getByName(host);
                if (address.isLoopbackAddress() || address.isSiteLocalAddress() || address.isLinkLocalAddress() || address.isAnyLocalAddress()) {
                    throw new WorkspaceException("Blocked SSRF attempt to internal network host: " + host);
                }
            } catch (Exception e) {
                if (e instanceof WorkspaceException) {
                    throw (WorkspaceException) e;
                }
                throw new WorkspaceException("Failed to resolve repository host: " + host, e);
            }
        }
    }

    private void verifyDirectorySafety(File baseDir, File targetDir) {
        Path basePath = baseDir.toPath().toAbsolutePath().normalize();
        Path targetPath = targetDir.toPath().toAbsolutePath().normalize();

        if (!targetPath.startsWith(basePath)) {
            throw new WorkspaceException("Directory path traversal detected: " + targetDir.getAbsolutePath());
        }
    }

    List<String> buildCloneCommand(File targetDir, String repoUrl, String branch, String commitSha) {
        return buildCloneCommand(targetDir, repoUrl, branch, commitSha, null);
    }

    List<String> buildCloneCommand(File targetDir, String repoUrl, String branch, String commitSha, File referenceRepoDir) {
        List<String> cmd = new ArrayList<>();
        cmd.add("git");
        cmd.add("-c");
        cmd.add("core.longpaths=true");
        cmd.add("-c");
        cmd.add("http.lowSpeedLimit=1024");
        cmd.add("-c");
        cmd.add("http.lowSpeedTime=90");
        cmd.add("clone");
        boolean isHttp = repoUrl != null && (repoUrl.startsWith("http://") || repoUrl.startsWith("https://"));
        boolean needsExplicitCommit = commitSha != null && !commitSha.isBlank()
                && !"HEAD".equalsIgnoreCase(commitSha.trim())
                && !ZERO_SHA.equals(commitSha.trim())
                && VALID_SHA_PATTERN.matcher(commitSha.trim()).matches();
        if (isHttp && !needsExplicitCommit) {
            cmd.add("--depth");
            cmd.add("1");
        }
        if (referenceRepoDir != null && referenceRepoDir.exists()) {
            cmd.add("--reference-if-able");
            cmd.add(referenceRepoDir.getAbsolutePath());
            cmd.add("--dissociate");
        }
        if (branch != null && !branch.isBlank()) {
            cmd.add("--branch");
            cmd.add(branch);
        }
        cmd.add(repoUrl);
        cmd.add(targetDir.getAbsolutePath());
        return cmd;
    }

    private void cloneRepository(File targetDir, String repoUrl, String branch, String commitSha) {
        int cloneTimeoutSec = Math.max(properties.getScanner().getWorkspace().getGitCloneTimeoutSeconds(), 60);
        boolean isHttp = repoUrl != null && (repoUrl.startsWith("http://") || repoUrl.startsWith("https://"));
        File cacheDir = isHttp ? resolveRepoCacheDir(repoUrl) : null;
        File validReference = (cacheDir != null && new File(cacheDir, "HEAD").exists()) ? cacheDir : null;
        if (validReference != null) {
            log.info("Cloning repository {} using local reference cache {} into {} (timeout={}s)",
                    repoUrl, validReference.getAbsolutePath(), targetDir.getAbsolutePath(), cloneTimeoutSec);
        } else {
            log.info("Cloning repository {} into {} (timeout={}s)", repoUrl, targetDir.getAbsolutePath(), cloneTimeoutSec);
        }

        List<String> cmd = buildCloneCommand(targetDir, repoUrl, branch, commitSha, validReference);
        executeCommand(cmd, null, cloneTimeoutSec, "git clone");

        if (isHttp && cacheDir != null) {
            updateRepoCacheQuietly(targetDir, cacheDir);
        }
    }

    private File resolveRepoCacheDir(String repoUrl) {
        try {
            File rootDir = new File(properties.getScanner().getWorkspace().getRootDir());
            File cacheBase = new File(rootDir, "git-cache");
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(repoUrl.trim().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (int i = 0; i < 8 && i < digest.length; i++) {
                hex.append(String.format("%02x", digest[i]));
            }
            File cacheDir = new File(cacheBase, hex.toString());
            verifyDirectorySafety(cacheBase, cacheDir);
            return cacheDir;
        } catch (Exception e) {
            log.debug("Unable to resolve git cache directory: {}", e.getMessage());
            return null;
        }
    }

    private void updateRepoCacheQuietly(File clonedDir, File cacheDir) {
        try {
            if (!cacheDir.getParentFile().exists()) {
                cacheDir.getParentFile().mkdirs();
            }
            if (!cacheDir.exists()) {
                executeCommand(List.of("git", "clone", "--bare", clonedDir.getAbsolutePath(), cacheDir.getAbsolutePath()),
                        null, 60, "populate git-cache");
            } else if (new File(cacheDir, "HEAD").exists()) {
                executeCommand(List.of("git", "-C", cacheDir.getAbsolutePath(), "fetch", clonedDir.getAbsolutePath(), "+refs/*:refs/*"),
                        null, 60, "refresh git-cache");
            }
        } catch (Exception e) {
            log.debug("Non-fatal git-cache update skipped for {}: {}", cacheDir.getAbsolutePath(), e.getMessage());
        }
    }

    boolean tryDeleteDirectoryWithRetries(File dir, int maxAttempts) {
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                if (!dir.exists()) {
                    return true;
                }
                clearReadOnlyAttributes(dir);
                FileUtils.deleteDirectory(dir);
                return !dir.exists();
            } catch (IOException e) {
                log.debug("Attempt {}/{} failed to delete {}: {}", attempt, maxAttempts, dir.getAbsolutePath(), e.getMessage());
                if (attempt < maxAttempts) {
                    try {
                        Thread.sleep(300L * attempt);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        return false;
                    }
                }
            }
        }
        return !dir.exists();
    }

    private void clearReadOnlyAttributes(File root) {
        try (var stream = Files.walk(root.toPath())) {
            stream.forEach(p -> {
                File f = p.toFile();
                if (!f.canWrite()) {
                    f.setWritable(true);
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void terminateProcessTree(Process process) {
        try {
            process.toHandle().descendants().forEach(ph -> {
                try {
                    ph.destroyForcibly();
                } catch (Exception ignored) {
                }
            });
        } catch (Exception ignored) {
        }
        process.destroyForcibly();
        try {
            process.waitFor(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private String checkoutCommit(File repoDir, String commitSha, String branch) {
        if (commitSha != null && !commitSha.isBlank() && !ZERO_SHA.equals(commitSha) && VALID_SHA_PATTERN.matcher(commitSha).matches()) {
            log.info("Checking out specified commit {} in {}", commitSha, repoDir.getAbsolutePath());
            List<String> checkoutCmd = List.of("git", "checkout", commitSha);
            executeCommand(checkoutCmd, repoDir, 30, "git checkout commit");
            return commitSha;
        }

        // Resolve current HEAD commit
        List<String> revParseCmd = List.of("git", "rev-parse", "HEAD");
        String headSha = executeCommandWithOutput(revParseCmd, repoDir, 10, "git rev-parse HEAD").trim();
        log.info("Resolved HEAD commit SHA: {}", headSha);
        return headSha;
    }

    private void executeCommand(List<String> command, File workingDir, int timeoutSeconds, String description) {
        executeCommandWithOutput(command, workingDir, timeoutSeconds, description);
    }

    private String executeCommandWithOutput(List<String> command, File workingDir, int timeoutSeconds, String description) {
        ProcessBuilder pb = new ProcessBuilder(command);
        if (workingDir != null) {
            pb.directory(workingDir);
        }
        pb.redirectErrorStream(true);

        try {
            Process process = pb.start();
            StringBuilder sb = new StringBuilder();
            Thread drainer = new Thread(() -> {
                try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        if (sb.length() < 65536) {
                            sb.append(line).append("\n");
                        }
                    }
                } catch (IOException ignored) {
                }
            }, "ws-proc-drainer");
            drainer.setDaemon(true);
            drainer.start();

            boolean finished = process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
            if (!finished) {
                terminateProcessTree(process);
                drainer.join(1000);
                throw new WorkspaceException("Command timed out after " + timeoutSeconds + "s: " + description);
            }

            drainer.join(2000);
            int exitCode = process.exitValue();
            if (exitCode != 0) {
                throw new WorkspaceException("Command failed with exit code " + exitCode + ": " + description + "\nOutput: " + sb);
            }

            return sb.toString();
        } catch (Exception e) {
            if (e instanceof WorkspaceException) {
                throw (WorkspaceException) e;
            }
            throw new WorkspaceException("Execution failed for " + description + ": " + e.getMessage(), e);
        }
    }
}

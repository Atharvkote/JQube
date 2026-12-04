package net.jqube.scanner.services;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.exceptions.DockerExecutionException;
import net.jqube.scanner.publishers.ScanLogPublisher;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class DockerExecutionService {

    private final ScannerProperties properties;
    private final ScanLogPublisher logPublisher;

    @PostConstruct
    public void verifyDockerAtStartup() {
        try {
            verifyDockerConnectivity();
            log.info("Docker daemon connectivity verified successfully.");
        } catch (Exception e) {
            log.error("CRITICAL: Docker daemon is not accessible: {}", e.getMessage());
            // Do not fail startup entirely in case Docker starts slightly later, but log clear warning
        }
    }

    public void verifyDockerConnectivity() {
        String dockerBin = properties.getScanner().getDocker().getExecutable();
        List<String> command = List.of(dockerBin, "info");
        ProcessBuilder pb = new ProcessBuilder(command);
        try {
            Process process = pb.start();
            boolean finished = process.waitFor(15, TimeUnit.SECONDS);
            if (!finished) {
                process.destroyForcibly();
                throw new DockerExecutionException("Docker connectivity check timed out");
            }
            if (process.exitValue() != 0) {
                throw new DockerExecutionException("Docker daemon is not running (exit code " + process.exitValue() + ")");
            }
        } catch (Exception e) {
            if (e instanceof DockerExecutionException) {
                throw (DockerExecutionException) e;
            }
            throw new DockerExecutionException("Failed to connect to Docker daemon: " + e.getMessage(), e);
        }
    }

    public DockerExecutionResult runContainer(
            UUID jobId,
            UUID qubeId,
            String toolName,
            String image,
            File sourcesDir,
            File reportsDir,
            List<String> toolCommandArgs,
            boolean networkEnabled,
            int timeoutSeconds
    ) {
        String dockerBin = properties.getScanner().getDocker().getExecutable();
        String containerName = "jqube-" + toolName.toLowerCase() + "-" + jobId;

        // Ensure directories exist and have open permissions for container user processes
        if (!reportsDir.exists()) {
            reportsDir.mkdirs();
        }
        ensureDirectoryPermissions(reportsDir);
        ensureDirectoryPermissions(sourcesDir);

        List<String> command = new ArrayList<>();
        command.add(dockerBin);
        command.add("run");
        command.add("--rm");
        command.add("--name");
        command.add(containerName);

        // Security and resource limits
        command.add("--memory");
        command.add(properties.getScanner().getDocker().getMemoryLimit());
        command.add("--cpus");
        command.add(properties.getScanner().getDocker().getCpusLimit());
        command.add("--pids-limit");
        command.add(String.valueOf(properties.getScanner().getDocker().getPidsLimit()));
        command.add("--security-opt");
        command.add("no-new-privileges");

        if (!networkEnabled) {
            command.add("--network");
            command.add("none");
        } else {
            command.add("--dns");
            command.add("8.8.8.8");
            command.add("--dns");
            command.add("1.1.1.1");
        }

        boolean inContainer = isRunningInContainer();
        List<String> effectiveArgs = new ArrayList<>();

        if (inContainer) {
            // DooD (Docker-out-of-Docker): Mount volumes from this scanner container
            String currentContainer = System.getenv("CONTAINER_NAME");
            if (currentContainer == null || currentContainer.isBlank()) {
                currentContainer = System.getenv("HOSTNAME");
            }
            if (currentContainer == null || currentContainer.isBlank()) {
                currentContainer = "jqube-scanner";
            }
            command.add("--volumes-from");
            command.add(currentContainer);

            // Translate /src and /reports to actual absolute container volume paths
            String srcAbs = normalizePathForDocker(sourcesDir.getAbsolutePath());
            String repAbs = normalizePathForDocker(reportsDir.getAbsolutePath());

            if (toolCommandArgs != null) {
                for (String arg : toolCommandArgs) {
                    if ("/src".equals(arg)) {
                        effectiveArgs.add(srcAbs);
                    } else if (arg.startsWith("/src/")) {
                        effectiveArgs.add(srcAbs + arg.substring(4));
                    } else if ("/reports".equals(arg)) {
                        effectiveArgs.add(repAbs);
                    } else if (arg.startsWith("/reports/")) {
                        effectiveArgs.add(repAbs + arg.substring(8));
                    } else {
                        effectiveArgs.add(arg);
                    }
                }
            }
        } else {
            // Host execution (Local development): Mount local directories to /src and /reports
            String sourcesMount = normalizePathForDocker(sourcesDir.getAbsolutePath()) + ":/src:ro";
            String reportsMount = normalizePathForDocker(reportsDir.getAbsolutePath()) + ":/reports:rw";
            command.add("-v");
            command.add(sourcesMount);
            command.add("-v");
            command.add(reportsMount);

            if (toolCommandArgs != null) {
                effectiveArgs.addAll(toolCommandArgs);
            }
        }

        // Image
        command.add(image);

        // Tool specific arguments
        command.addAll(effectiveArgs);

        String dockerCmdString = String.join(" ", command);
        log.info("Executing container for jobId={}, tool={}: {}", jobId, toolName, dockerCmdString);

        // Immediately publish live container lifecycle events to RabbitMQ/SSE so user sees instant progress in UI
        logPublisher.publishInfo(qubeId, jobId, "DOCKER", "CONTAINER_EXEC",
                String.format("Executing container for jobId=%s, tool=%s: %s", jobId, toolName.toUpperCase(), dockerCmdString));
        logPublisher.publishInfo(qubeId, jobId, "DOCKER", "CONTAINER_STARTING",
                String.format("Spawning container '%s' [%s] with memory %s, cpus %s", containerName, image,
                        properties.getScanner().getDocker().getMemoryLimit(), properties.getScanner().getDocker().getCpusLimit()));
        logPublisher.publishInfo(qubeId, jobId, "DOCKER", "VOLUME_MOUNT",
                String.format("Mounted workspace source volume (/src:ro) and report output directory (/reports:rw) for %s", toolName.toUpperCase()));
        logPublisher.publishInfo(qubeId, jobId, toolName.toUpperCase(), "TOOL_EXEC",
                String.format("Executing %s security engine against repository workspace...", toolName.toUpperCase()));

        ProcessBuilder pb = new ProcessBuilder(command);
        List<String> stdoutLines = new CopyOnWriteArrayList<>();
        List<String> stderrLines = new CopyOnWriteArrayList<>();

        long startTime = System.currentTimeMillis();
        boolean timedOut = false;
        int exitCode = -1;

        Process process = null;
        try {
            process = pb.start();

            Process finalProcess = process;
            Thread stdoutThread = new Thread(() -> streamOutput(finalProcess.getInputStream(), stdoutLines, qubeId, jobId, toolName, false));
            Thread stderrThread = new Thread(() -> streamOutput(finalProcess.getErrorStream(), stderrLines, qubeId, jobId, toolName, true));

            stdoutThread.start();
            stderrThread.start();

            boolean finished = process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
            if (!finished) {
                timedOut = true;
                log.warn("Container {} timed out after {} seconds. Forcing termination.", containerName, timeoutSeconds);
                stopAndRemoveContainer(containerName);
                process.destroyForcibly();
            } else {
                exitCode = process.exitValue();
            }

            stdoutThread.join(3000);
            stderrThread.join(3000);

        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Execution interrupted for container {}. Stopping container.", containerName);
            stopAndRemoveContainer(containerName);
            if (process != null) {
                process.destroyForcibly();
            }
            throw new DockerExecutionException("Execution interrupted for tool " + toolName, e);
        } catch (Exception e) {
            stopAndRemoveContainer(containerName);
            throw new DockerExecutionException("Failed to execute tool container " + toolName + ": " + e.getMessage(), e);
        } finally {
            // Safety cleanup just in case --rm didn't trigger
            forceCleanupContainer(containerName);
        }

        long durationMs = System.currentTimeMillis() - startTime;
        log.info("Container {} finished: exitCode={}, duration={}ms, timedOut={}", containerName, exitCode, durationMs, timedOut);

        logPublisher.publishInfo(qubeId, jobId, "DOCKER", "CONTAINER_FINISHED",
                String.format("Container %s finished: exitCode=%d, duration=%dms, timedOut=%s",
                        containerName, exitCode, durationMs, timedOut));
        logPublisher.publishInfo(qubeId, jobId, toolName.toUpperCase(), "TOOL_FINISHED",
                String.format("%s scan container completed in %dms (exit code %d)", toolName.toUpperCase(), durationMs, exitCode));

        return DockerExecutionResult.builder()
                .exitCode(exitCode)
                .durationMs(durationMs)
                .timedOut(timedOut)
                .stdoutLines(new ArrayList<>(stdoutLines))
                .stderrLines(new ArrayList<>(stderrLines))
                .build();
    }

    private void streamOutput(java.io.InputStream stream, List<String> buffer, UUID qubeId, UUID jobId, String toolName, boolean isError) {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                buffer.add(line);
                logPublisher.publishToolOutput(qubeId, jobId, toolName, line, isError);
            }
        } catch (Exception e) {
            log.trace("Finished reading stream for tool {}", toolName);
        }
    }

    private void stopAndRemoveContainer(String containerName) {
        String dockerBin = properties.getScanner().getDocker().getExecutable();
        try {
            new ProcessBuilder(dockerBin, "stop", "-t", "5", containerName).start().waitFor(10, TimeUnit.SECONDS);
        } catch (Exception ignored) {
        }
        try {
            new ProcessBuilder(dockerBin, "rm", "-f", containerName).start().waitFor(10, TimeUnit.SECONDS);
        } catch (Exception ignored) {
        }
    }

    private void forceCleanupContainer(String containerName) {
        String dockerBin = properties.getScanner().getDocker().getExecutable();
        try {
            new ProcessBuilder(dockerBin, "rm", "-f", containerName).start().waitFor(5, TimeUnit.SECONDS);
        } catch (Exception ignored) {
        }
    }

    private String normalizePathForDocker(String windowsPath) {
        return windowsPath.replace('\\', '/');
    }

    private boolean isRunningInContainer() {
        return new File("/.dockerenv").exists()
                || System.getenv("CONTAINER_NAME") != null
                || (System.getenv("JQUBE_WORKSPACE_ROOT") != null && System.getenv("JQUBE_WORKSPACE_ROOT").startsWith("/"));
    }

    private void ensureDirectoryPermissions(File dir) {
        if (dir == null || !dir.exists()) return;
        try {
            dir.setReadable(true, false);
            dir.setWritable(true, false);
            dir.setExecutable(true, false);
            java.nio.file.Files.setPosixFilePermissions(
                    dir.toPath(),
                    java.nio.file.attribute.PosixFilePermissions.fromString("rwxrwxrwx")
            );
        } catch (Exception ignored) {
            try {
                dir.setReadable(true, false);
                dir.setWritable(true, false);
                dir.setExecutable(true, false);
            } catch (Exception ignored2) {}
        }
    }
}

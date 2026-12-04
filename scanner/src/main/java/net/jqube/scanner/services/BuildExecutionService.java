package net.jqube.scanner.services;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.enums.EvidenceCheckStatus;
import net.jqube.scanner.enums.EvidenceCheckType;
import net.jqube.scanner.models.verification.VerificationEvidenceItem;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class BuildExecutionService {

    private static final int BUILD_TIMEOUT_SECONDS = 180;
    private static final int MAX_LOG_LENGTH = 50000;

    public VerificationEvidenceItem executeBuild(File workspaceDir) {
        Instant startedAt = Instant.now();

        // 1. Detect Build System
        File pomXml = new File(workspaceDir, "pom.xml");
        File buildGradle = new File(workspaceDir, "build.gradle");
        File buildGradleKts = new File(workspaceDir, "build.gradle.kts");
        File packageJson = new File(workspaceDir, "package.json");

        List<String> command = new ArrayList<>();
        String toolName;
        String toolVersion = "unknown";

        boolean isWindows = System.getProperty("os.name").toLowerCase().contains("win");

        if (pomXml.exists()) {
            toolName = "maven";
            File mvnw = new File(workspaceDir, isWindows ? "mvnw.cmd" : "mvnw");
            if (mvnw.exists()) {
                command.add(mvnw.getAbsolutePath());
            } else {
                command.add(isWindows ? "mvn.cmd" : "mvn");
            }
            command.add("compile");
            command.add("-DskipTests");
            command.add("-B");
        } else if (buildGradle.exists() || buildGradleKts.exists()) {
            toolName = "gradle";
            File gradlew = new File(workspaceDir, isWindows ? "gradlew.bat" : "gradlew");
            if (gradlew.exists()) {
                command.add(gradlew.getAbsolutePath());
            } else {
                command.add(isWindows ? "gradle.bat" : "gradle");
            }
            command.add("classes");
            command.add("-x");
            command.add("test");
        } else if (packageJson.exists()) {
            toolName = "npm";
            command.add(isWindows ? "npm.cmd" : "npm");
            command.add("run");
            command.add("build");
        } else {
            // No recognized build tool
            return VerificationEvidenceItem.builder()
                    .checkType(EvidenceCheckType.BUILD_VERIFICATION)
                    .status(EvidenceCheckStatus.NOT_CONFIGURED)
                    .toolName("none")
                    .toolVersion("none")
                    .command("none")
                    .exitCode(0)
                    .startedAt(startedAt)
                    .completedAt(Instant.now())
                    .durationMs(0L)
                    .resultSummaryJson("{\"buildTool\":\"none\",\"status\":\"NOT_CONFIGURED\"}")
                    .outputExcerpt("No build descriptor found (pom.xml, build.gradle, package.json).")
                    .build();
        }

        // 2. Execute Build Process Safely
        StringBuilder output = new StringBuilder();
        int exitCode = -1;
        EvidenceCheckStatus status;

        try {
            ProcessBuilder pb = new ProcessBuilder(command);
            pb.directory(workspaceDir);
            pb.redirectErrorStream(true);

            // Sanitize environment: do not pass sensitive server tokens or database credentials
            pb.environment().remove("JQUBE_INTERNAL_API_TOKEN");
            pb.environment().remove("JWT_SECRET_KEY");
            pb.environment().remove("AES_ENCRYPTION_KEY");
            pb.environment().remove("SPRING_DATASOURCE_PASSWORD");

            Process process = pb.start();

            try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    if (output.length() < MAX_LOG_LENGTH) {
                        output.append(line).append("\n");
                    }
                }
            }

            boolean finished = process.waitFor(BUILD_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            if (!finished) {
                process.destroyForcibly();
                status = EvidenceCheckStatus.TIMED_OUT;
                output.append("\n[TIMEOUT] Build execution timed out after ").append(BUILD_TIMEOUT_SECONDS).append("s");
            } else {
                exitCode = process.exitValue();
                status = (exitCode == 0) ? EvidenceCheckStatus.PASSED : EvidenceCheckStatus.FAILED;
            }
        } catch (Exception e) {
            log.warn("Failed to execute build command {}: {}", command, e.getMessage());
            status = EvidenceCheckStatus.EXECUTION_ERROR;
            output.append("\n[EXECUTION_ERROR] ").append(e.getMessage());
        }

        Instant completedAt = Instant.now();
        long duration = Math.max(0, completedAt.toEpochMilli() - startedAt.toEpochMilli());

        String excerpt = output.toString();
        if (excerpt.length() > MAX_LOG_LENGTH) {
            excerpt = excerpt.substring(0, MAX_LOG_LENGTH) + "\n... [TRUNCATED at 50KB]";
        }

        String summaryJson = String.format("{\"tool\":\"%s\",\"exitCode\":%d,\"durationMs\":%d,\"status\":\"%s\"}",
                toolName, exitCode, duration, status);

        return VerificationEvidenceItem.builder()
                .checkType(EvidenceCheckType.BUILD_VERIFICATION)
                .status(status)
                .toolName(toolName)
                .toolVersion(toolVersion)
                .command(String.join(" ", command))
                .exitCode(exitCode)
                .startedAt(startedAt)
                .completedAt(completedAt)
                .durationMs(duration)
                .resultSummaryJson(summaryJson)
                .outputExcerpt(excerpt)
                .build();
    }
}

package net.jqube.scanner.scanners;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.enums.ToolExecutionStatus;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import net.jqube.scanner.models.report.ToolExecutionResult;
import net.jqube.scanner.parsers.ReportParser;
import net.jqube.scanner.publishers.ScanProgressPublisher;
import net.jqube.scanner.services.DockerExecutionResult;
import net.jqube.scanner.services.DockerExecutionService;
import net.jqube.scanner.services.WorkspaceContext;
import org.springframework.stereotype.Component;

import java.io.File;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class GitleaksScanner implements ToolScanner {

    private final DockerExecutionService dockerExecutionService;
    private final ScannerProperties properties;
    private final ReportParser reportParser;
    private final ScanProgressPublisher progressPublisher;

    @Override
    public String getToolName() {
        return "GITLEAKS";
    }

    @Override
    public ToolExecutionResult scan(WorkspaceContext context) {
        String toolName = getToolName();
        progressPublisher.notifyToolStarted(context.getQubeId(), context.getJobId(), toolName);

        String image = properties.getScanner().getDocker().getGitleaksImage();
        int timeoutSeconds = properties.getScanner().getDocker().getToolTimeoutSeconds();

        List<String> commandArgs = List.of(
                "detect",
                "--source", "/src",
                "--report-path", "/reports/gitleaks.json",
                "--report-format", "json",
                "--redact",
                "--verbose"
        );

        File reportFile = new File(context.getReportsDir(), "gitleaks.json");

        try {
            DockerExecutionResult execResult = dockerExecutionService.runContainer(
                    context.getJobId(),
                    context.getQubeId(),
                    toolName,
                    image,
                    context.getSourcesDir(),
                    context.getReportsDir(),
                    commandArgs,
                    false, // Gitleaks does not need internet
                    timeoutSeconds
            );

            if (execResult.isTimedOut()) {
                progressPublisher.notifyToolFailed(context.getQubeId(), context.getJobId(), toolName, "Execution timed out");
                return ToolExecutionResult.builder()
                        .toolName(toolName)
                        .status(ToolExecutionStatus.TIMED_OUT)
                        .durationMs(execResult.getDurationMs())
                        .exitCode(execResult.getExitCode())
                        .errorMessage("Gitleaks scan timed out after " + timeoutSeconds + "s")
                        .build();
            }

            // Gitleaks returns 0 (clean) or 1 (leaks found). Both create a report file if leaks exist, or empty report if clean.
            // If clean, gitleaks might create an empty array [] or empty file.
            if (!reportFile.exists()) {
                // If exit code was 0 and no report file was generated, it means 0 leaks found. Create empty json array.
                if (execResult.getExitCode() == 0) {
                    org.apache.commons.io.FileUtils.writeStringToFile(reportFile, "[]", java.nio.charset.StandardCharsets.UTF_8);
                } else {
                    String error = "Gitleaks report was not generated (exit code: " + execResult.getExitCode() + ")";
                    progressPublisher.notifyToolFailed(context.getQubeId(), context.getJobId(), toolName, error);
                    return ToolExecutionResult.builder()
                            .toolName(toolName)
                            .status(ToolExecutionStatus.FAILED)
                            .durationMs(execResult.getDurationMs())
                            .exitCode(execResult.getExitCode())
                            .errorMessage(error)
                            .build();
                }
            }

            List<NormalizedFinding> findings = reportParser.parseGitleaksReport(reportFile);
            progressPublisher.notifyToolFinished(context.getQubeId(), context.getJobId(), toolName, "SUCCEEDED", findings.size(), execResult.getDurationMs());

            return ToolExecutionResult.builder()
                    .toolName(toolName)
                    .status(ToolExecutionStatus.SUCCEEDED)
                    .durationMs(execResult.getDurationMs())
                    .exitCode(execResult.getExitCode())
                    .reportFile(reportFile)
                    .findings(findings)
                    .build();

        } catch (Exception e) {
            log.error("Gitleaks scan failed for jobId={}: {}", context.getJobId(), e.getMessage(), e);
            progressPublisher.notifyToolFailed(context.getQubeId(), context.getJobId(), toolName, e.getMessage());
            return ToolExecutionResult.builder()
                    .toolName(toolName)
                    .status(ToolExecutionStatus.FAILED)
                    .durationMs(0)
                    .exitCode(-1)
                    .errorMessage(e.getMessage())
                    .build();
        }
    }
}

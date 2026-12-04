package net.jqube.scanner.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.enums.EvidenceCheckStatus;
import net.jqube.scanner.enums.EvidenceCheckType;
import net.jqube.scanner.enums.ToolExecutionStatus;
import net.jqube.scanner.models.report.ScanSummaryReport.NormalizedFinding;
import net.jqube.scanner.models.report.ToolExecutionResult;
import net.jqube.scanner.models.verification.VerificationEvidenceItem;
import net.jqube.scanner.scanners.SemgrepScanner;
import org.springframework.stereotype.Service;

import java.io.File;
import java.time.Instant;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class SecurityRescanService {

    private final SemgrepScanner semgrepScanner;
    private final DockerExecutionService dockerExecutionService;
    private final ScannerProperties properties;
    private final ObjectMapper objectMapper;

    private static final int MAX_LOG_LENGTH = 50000;

    public VerificationEvidenceItem executeRescan(
            UUID jobId,
            UUID qubeId,
            File sourcesDir,
            File reportsDir,
            String targetRuleId,
            String targetFilePath
    ) {
        Instant startedAt = Instant.now();
        log.info("Executing security rescan for targetRule={} targetFile={}", targetRuleId, targetFilePath);

        String semgrepImage = properties.getScanner().getDocker().getSemgrepImage();

        // 1. Verify Docker connectivity
        try {
            dockerExecutionService.verifyDockerConnectivity();
        } catch (Exception e) {
            log.warn("Docker connectivity verification failed for rescan: {}", e.getMessage());
            Instant completedAt = Instant.now();
            return VerificationEvidenceItem.builder()
                    .checkType(EvidenceCheckType.SECURITY_RESCAN)
                    .status(EvidenceCheckStatus.EXECUTION_ERROR)
                    .toolName("SEMGREP")
                    .toolVersion(semgrepImage)
                    .command("docker run semgrep scan")
                    .exitCode(1)
                    .startedAt(startedAt)
                    .completedAt(completedAt)
                    .durationMs(Math.max(0, completedAt.toEpochMilli() - startedAt.toEpochMilli()))
                    .resultSummaryJson("{\"error\":\"Docker daemon unavailable\",\"targetVulnerabilityResolved\":false}")
                    .outputExcerpt("Docker daemon is not accessible: " + e.getMessage() + ". Verification cannot execute in unisolated environment.")
                    .build();
        }

        // 2. Execute Semgrep Scanner on Candidate Workspace
        WorkspaceContext context = WorkspaceContext.builder()
                .jobId(jobId)
                .qubeId(qubeId)
                .sourcesDir(sourcesDir)
                .reportsDir(reportsDir)
                .resolvedCommitSha("HEAD")
                .build();

        ToolExecutionResult result = semgrepScanner.scan(context);

        Instant completedAt = Instant.now();
        long duration = Math.max(0, completedAt.toEpochMilli() - startedAt.toEpochMilli());

        if (result.getStatus() == ToolExecutionStatus.FAILED) {
            return VerificationEvidenceItem.builder()
                    .checkType(EvidenceCheckType.SECURITY_RESCAN)
                    .status(EvidenceCheckStatus.FAILED)
                    .toolName("SEMGREP")
                    .toolVersion(semgrepImage)
                    .command("semgrep scan --config auto --json /src")
                    .exitCode(result.getExitCode())
                    .startedAt(startedAt)
                    .completedAt(completedAt)
                    .durationMs(duration)
                    .resultSummaryJson("{\"error\":\"Scanner execution failed\",\"targetVulnerabilityResolved\":false}")
                    .outputExcerpt(truncate(result.getErrorMessage()))
                    .build();
        }

        if (result.getStatus() == ToolExecutionStatus.TIMED_OUT) {
            return VerificationEvidenceItem.builder()
                    .checkType(EvidenceCheckType.SECURITY_RESCAN)
                    .status(EvidenceCheckStatus.TIMED_OUT)
                    .toolName("SEMGREP")
                    .toolVersion(semgrepImage)
                    .command("semgrep scan --config auto --json /src")
                    .exitCode(result.getExitCode())
                    .startedAt(startedAt)
                    .completedAt(completedAt)
                    .durationMs(duration)
                    .resultSummaryJson("{\"error\":\"Scanner execution timed out\",\"targetVulnerabilityResolved\":false}")
                    .outputExcerpt("Scanner execution timed out after timeout window.")
                    .build();
        }

        // 3. Compare findings against target baseline
        List<NormalizedFinding> findings = result.getFindings() != null ? result.getFindings() : List.of();
        boolean targetResolved = true;
        int newHighOrCriticalCount = 0;
        int totalFindings = findings.size();

        for (NormalizedFinding f : findings) {
            boolean matchesRule = targetRuleId != null && targetRuleId.equalsIgnoreCase(f.ruleId());
            boolean matchesFile = targetFilePath != null && f.filePath() != null &&
                    (f.filePath().endsWith(targetFilePath) || targetFilePath.endsWith(f.filePath()));

            if (matchesRule && matchesFile) {
                targetResolved = false;
            } else if (matchesFile && ("CRITICAL".equalsIgnoreCase(f.severity()) || "HIGH".equalsIgnoreCase(f.severity()))) {
                // A new Critical/High vulnerability was introduced in the patched file
                newHighOrCriticalCount++;
            }
        }

        EvidenceCheckStatus status;
        if (!targetResolved) {
            status = EvidenceCheckStatus.FAILED;
        } else if (newHighOrCriticalCount > 0) {
            status = EvidenceCheckStatus.FAILED;
        } else {
            status = EvidenceCheckStatus.PASSED;
        }

        Map<String, Object> summaryMap = new HashMap<>();
        summaryMap.put("targetVulnerabilityResolved", targetResolved);
        summaryMap.put("targetRuleId", targetRuleId);
        summaryMap.put("targetFilePath", targetFilePath);
        summaryMap.put("totalFindingsCount", totalFindings);
        summaryMap.put("newFindingsCount", totalFindings);
        summaryMap.put("newCriticalOrHighFindingsCount", newHighOrCriticalCount);
        summaryMap.put("scannerStatus", result.getStatus().name());

        String summaryJson = "{}";
        try {
            summaryJson = objectMapper.writeValueAsString(summaryMap);
        } catch (Exception ignored) {}

        String excerpt = String.format("Rescan completed with %d findings. Target resolved: %b. New Critical/High: %d.",
                totalFindings, targetResolved, newHighOrCriticalCount);

        return VerificationEvidenceItem.builder()
                .checkType(EvidenceCheckType.SECURITY_RESCAN)
                .status(status)
                .toolName("SEMGREP")
                .toolVersion(semgrepImage)
                .command("semgrep scan --config auto --json /src")
                .exitCode(result.getExitCode())
                .startedAt(startedAt)
                .completedAt(completedAt)
                .durationMs(duration)
                .resultSummaryJson(summaryJson)
                .outputExcerpt(excerpt)
                .build();
    }

    private String truncate(String text) {
        if (text == null) return "";
        return text.length() > MAX_LOG_LENGTH ? text.substring(0, MAX_LOG_LENGTH) + "\n... [TRUNCATED]" : text;
    }
}

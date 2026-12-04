package net.jqube.scanner.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.enums.EvidenceCheckStatus;
import net.jqube.scanner.enums.EvidenceCheckType;
import net.jqube.scanner.models.messages.FilePatchItem;
import net.jqube.scanner.models.verification.VerificationEvidenceItem;
import net.jqube.scanner.models.verification.VerificationReport;
import net.jqube.scanner.parsers.EvidenceChecksumUtil;
import org.springframework.stereotype.Service;

import java.io.File;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class IndependentVerificationService {

    private final WorkspaceService workspaceService;
    private final PatchApplicationService patchApplicationService;
    private final BuildExecutionService buildExecutionService;
    private final RegressionTestExecutionService regressionTestExecutionService;
    private final SecurityRescanService securityRescanService;
    private final ServerIngestionClient serverIngestionClient;
    private final SafeCleanupService cleanupService;
    private final ObjectMapper objectMapper;

    public VerificationReport executeVerification(
            UUID candidateId,
            UUID revisionId,
            UUID qubeId,
            UUID jobId,
            String repoUrl,
            String baseCommitSha,
            String candidateSnapshotId,
            String filePath,
            String unifiedDiff,
            String expectedPatchHash,
            String targetRuleId
    ) {
        return executeVerification(
                candidateId, revisionId, qubeId, jobId, repoUrl, baseCommitSha,
                candidateSnapshotId, filePath, unifiedDiff, expectedPatchHash, targetRuleId, null
        );
    }

    public VerificationReport executeVerification(
            UUID candidateId,
            UUID revisionId,
            UUID qubeId,
            UUID jobId,
            String repoUrl,
            String baseCommitSha,
            String candidateSnapshotId,
            String filePath,
            String unifiedDiff,
            String expectedPatchHash,
            String targetRuleId,
            List<FilePatchItem> files
    ) {
        Instant startedAt = Instant.now();
        log.info("Starting independent verification for candidateId={} revisionId={} baseCommit={}",
                candidateId, revisionId, baseCommitSha);

        List<VerificationEvidenceItem> evidenceList = new ArrayList<>();
        WorkspaceContext context = null;
        File reportsDir = null;

        try {
            // 1. Prepare isolated workspace
            context = workspaceService.prepareWorkspace(jobId, qubeId, repoUrl, null, baseCommitSha);
            File sourcesDir = context.getSourcesDir();
            reportsDir = context.getReportsDir();

            // 2. Patch Application & Scope Validation (Multi-file or Single-file)
            VerificationEvidenceItem patchEvidence;
            if (files != null && !files.isEmpty()) {
                log.info("Applying multi-file patch set ({} files) for candidateId={}", files.size(), candidateId);
                patchEvidence = patchApplicationService.applyMultiFilePatches(sourcesDir, files, expectedPatchHash);
            } else {
                patchEvidence = patchApplicationService.applyPatch(
                        sourcesDir,
                        filePath,
                        unifiedDiff,
                        expectedPatchHash
                );
            }
            evidenceList.add(patchEvidence);

            if (patchEvidence.status() == EvidenceCheckStatus.PASSED) {
                // 3. Isolated Build Verification
                VerificationEvidenceItem buildEvidence = buildExecutionService.executeBuild(sourcesDir);
                evidenceList.add(buildEvidence);

                // 4. Regression Test Execution
                VerificationEvidenceItem testEvidence = regressionTestExecutionService.executeTests(sourcesDir);
                evidenceList.add(testEvidence);

                // 5. Isolated Security Rescan
                VerificationEvidenceItem rescanEvidence = securityRescanService.executeRescan(
                        jobId,
                        qubeId,
                        sourcesDir,
                        reportsDir,
                        targetRuleId,
                        filePath
                );
                evidenceList.add(rescanEvidence);
            } else {
                // Preceding check failed — block subsequent steps
                evidenceList.add(createBlockedEvidence(EvidenceCheckType.BUILD_VERIFICATION, "Build blocked due to patch syntax/scope failure"));
                evidenceList.add(createBlockedEvidence(EvidenceCheckType.REGRESSION_TESTS, "Regression tests blocked due to patch syntax/scope failure"));
                evidenceList.add(createBlockedEvidence(EvidenceCheckType.SECURITY_RESCAN, "Security rescan blocked due to patch syntax/scope failure"));
            }

        } catch (Exception e) {
            log.error("Verification execution error for candidateId={}: {}", candidateId, e.getMessage(), e);
            evidenceList.add(createErrorEvidence(EvidenceCheckType.SYNTAX_SCOPE, "Workspace or infrastructure error: " + e.getMessage()));
            evidenceList.add(createBlockedEvidence(EvidenceCheckType.BUILD_VERIFICATION, "Build blocked by infrastructure error"));
            evidenceList.add(createBlockedEvidence(EvidenceCheckType.REGRESSION_TESTS, "Regression tests blocked by infrastructure error"));
            evidenceList.add(createBlockedEvidence(EvidenceCheckType.SECURITY_RESCAN, "Security rescan blocked by infrastructure error"));
        }

        Instant completedAt = Instant.now();
        long duration = Math.max(0, completedAt.toEpochMilli() - startedAt.toEpochMilli());

        // 6. Compute Cryptographic Evidence Checksum
        String evidenceChecksum = EvidenceChecksumUtil.computeChecksum(
                candidateId != null ? candidateId.toString() : "",
                baseCommitSha,
                candidateSnapshotId,
                expectedPatchHash,
                evidenceList
        );

        VerificationReport report = VerificationReport.builder()
                .candidateId(candidateId)
                .revisionId(revisionId)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(candidateSnapshotId)
                .patchHash(expectedPatchHash)
                .evidenceChecksum(evidenceChecksum)
                .verificationEngineVersion("1.0.0")
                .startedAt(startedAt)
                .completedAt(completedAt)
                .durationMs(duration)
                .evidenceList(evidenceList)
                .build();

        // 7. Persist verification report locally to disk before transmission for durability
        if (reportsDir != null && reportsDir.exists()) {
            try {
                File reportFile = new File(reportsDir, "verification_report_" + candidateId + ".json");
                objectMapper.writeValue(reportFile, report);
                log.info("Locally persisted verification report to {}", reportFile.getAbsolutePath());
            } catch (Exception ex) {
                log.warn("Failed to locally persist verification report: {}", ex.getMessage());
            }
        }

        // 8. Deliver authenticated report to server with durable retry
        try {
            serverIngestionClient.sendVerificationReport(report);
            log.info("Delivered verification report to server for candidateId={}", candidateId);
        } catch (Exception e) {
            log.error("Failed to transmit verification report to server for candidateId={}: {}", candidateId, e.getMessage());
            throw new RuntimeException("Report delivery failed to server: " + e.getMessage(), e);
        } finally {
            if (context != null) {
                try {
                    cleanupService.cleanupWorkspace(context);
                } catch (Exception e) {
                    log.warn("Failed to cleanup verification workspace: {}", e.getMessage());
                }
            }
        }

        return report;
    }

    private VerificationEvidenceItem createBlockedEvidence(EvidenceCheckType type, String reason) {
        return VerificationEvidenceItem.builder()
                .checkType(type)
                .status(EvidenceCheckStatus.BLOCKED)
                .toolName("none")
                .toolVersion("none")
                .command("none")
                .exitCode(0)
                .startedAt(Instant.now())
                .completedAt(Instant.now())
                .durationMs(0L)
                .resultSummaryJson("{\"blocked\":true}")
                .outputExcerpt(reason)
                .build();
    }

    private VerificationEvidenceItem createErrorEvidence(EvidenceCheckType type, String error) {
        return VerificationEvidenceItem.builder()
                .checkType(type)
                .status(EvidenceCheckStatus.EXECUTION_ERROR)
                .toolName("system")
                .toolVersion("1.0.0")
                .command("workspace-init")
                .exitCode(1)
                .startedAt(Instant.now())
                .completedAt(Instant.now())
                .durationMs(0L)
                .resultSummaryJson("{\"error\":\"" + error + "\"}")
                .outputExcerpt(error)
                .build();
    }
}

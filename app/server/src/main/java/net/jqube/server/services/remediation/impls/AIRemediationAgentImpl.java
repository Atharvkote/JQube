package net.jqube.server.services.remediation.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.RemediationCandidateDTO;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.enums.VerificationStatus;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.remediation.RemediationAuditLog;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.repositories.RemediationAuditLogRepository;
import net.jqube.server.repositories.RemediationCandidateRepository;
import net.jqube.server.services.remediation.AIRemediationAgent;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AIRemediationAgentImpl implements AIRemediationAgent {

    private final RemediationCandidateRepository candidateRepository;
    private final RemediationAuditLogRepository auditLogRepository;
    private final net.jqube.server.services.remediation.providers.GeminiAIProvider geminiAIProvider;

    @Value("${jqube.ai.provider:jqube-neural}")
    private String defaultProvider;

    @Value("${jqube.ai.model:jqube-devsecops-v2}")
    private String defaultModel;

    @Override
    public RemediationCandidateDTO generateCandidatePatch(
            ScanFinding finding,
            Qube qube,
            String instructionOverride,
            String modelProvider
    ) {
        String provider = (modelProvider != null && !modelProvider.isBlank()) ? modelProvider : defaultProvider;
        String filePath = (finding.getFilePath() != null && !finding.getFilePath().isBlank())
                ? finding.getFilePath()
                : "UNKNOWN";

        String baseCommit = (finding.getScanJob() != null && finding.getScanJob().getCommitSha() != null)
                ? finding.getScanJob().getCommitSha()
                : "HEAD";

        // 1. Try Google Gemini / R-Agent Provider
        boolean isAiRequested = provider.toLowerCase().contains("ragent") || 
                                provider.toLowerCase().contains("gemini") || 
                                provider.toLowerCase().contains("ai") ||
                                provider.toLowerCase().contains("expert") ||
                                provider.toLowerCase().contains("flash") ||
                                provider.toLowerCase().contains("ollama");

        if (geminiAIProvider != null && (geminiAIProvider.isAvailable() || isAiRequested)) {
            RemediationCandidateDTO geminiCandidate = geminiAIProvider.generatePatch(finding, qube, instructionOverride, provider);
            if (geminiCandidate != null) {
                boolean isConflict = (geminiCandidate.rationale() != null && geminiCandidate.rationale().startsWith("CONFLICT:"))
                        || (geminiCandidate.title() != null && geminiCandidate.title().toLowerCase().contains("conflict"));

                if (isConflict) {
                    // Supersede previous candidates for this finding so old rejected candidates are not reused
                    supersedePreviousCandidates(finding.getId());

                    RemediationCandidate candidate = RemediationCandidate.builder()
                            .scanJob(finding.getScanJob())
                            .qubeId(finding.getQubeId())
                            .finding(finding)
                            .baseCommitSha(baseCommit)
                            .status(RemediationStatus.REQUIRES_HUMAN_REVIEW)
                            .title(geminiCandidate.title() != null ? geminiCandidate.title() : "Conflict: Package Manager")
                            .description(geminiCandidate.description())
                            .filePath(geminiCandidate.filePath() != null ? geminiCandidate.filePath() : filePath)
                            .originalCode(geminiCandidate.originalCode() != null ? geminiCandidate.originalCode() : "")
                            .patchedCode(geminiCandidate.patchedCode() != null ? geminiCandidate.patchedCode() : "")
                            .unifiedDiff("")
                            .rationale(geminiCandidate.rationale())
                            .patchHash("")
                            .modelProvider(geminiCandidate.modelProvider() != null ? geminiCandidate.modelProvider() : "R-Agent (" + provider + ")")
                            .modelVersion(defaultModel)
                            .verificationStatus(VerificationStatus.BLOCKED)
                            .errorMessage(geminiCandidate.rationale())
                            .approved(false)
                            .createdAt(Instant.now())
                            .updatedAt(Instant.now())
                            .build();

                    RemediationCandidate saved = candidateRepository.save(candidate);

                    auditLogRepository.save(RemediationAuditLog.builder()
                            .candidate(saved)
                            .action("PACKAGE_MANAGER_CONFLICT")
                            .message("Remediation halted due to package manager conflict: " + geminiCandidate.rationale())
                            .detailsJson(String.format("{\"provider\":\"%s\",\"file\":\"%s\",\"status\":\"CONFLICT\",\"rationale\":\"%s\"}",
                                    provider, filePath, (geminiCandidate.rationale() != null ? geminiCandidate.rationale().replace("\"", "\\\"") : "conflict")))
                            .createdAt(Instant.now())
                            .build());

                    return mapToDTO(saved, qube != null ? qube.getName() : "Qube");
                }

                if (geminiCandidate.unifiedDiff() != null && !geminiCandidate.unifiedDiff().isBlank()) {
                    // Supersede previous candidates for this finding so old rejected candidates are not reused
                    supersedePreviousCandidates(finding.getId());

                    RemediationCandidate candidate = RemediationCandidate.builder()
                            .scanJob(finding.getScanJob())
                            .qubeId(finding.getQubeId())
                            .finding(finding)
                            .baseCommitSha(baseCommit)
                            .status(RemediationStatus.PATCH_READY)
                            .title(geminiCandidate.title() != null ? geminiCandidate.title() : "Fix: " + finding.getTitle())
                            .description(geminiCandidate.description())
                            .filePath(geminiCandidate.filePath() != null ? geminiCandidate.filePath() : filePath)
                            .originalCode(geminiCandidate.originalCode())
                            .patchedCode(geminiCandidate.patchedCode())
                            .unifiedDiff(geminiCandidate.unifiedDiff())
                            .rationale(geminiCandidate.rationale())
                            .patchHash(geminiCandidate.patchHash())
                            .modelProvider(geminiCandidate.modelProvider() != null ? geminiCandidate.modelProvider() : "R-Agent (" + provider + ")")
                            .modelVersion(defaultModel)
                            .verificationStatus(VerificationStatus.NOT_RUN)
                            .approved(false)
                            .createdAt(Instant.now())
                            .updatedAt(Instant.now())
                            .build();

                    RemediationCandidate saved = candidateRepository.save(candidate);
                    return mapToDTO(saved, qube != null ? qube.getName() : "Qube");
                } else {
                    log.warn("Gemini / R-Agent service did not return unified diff for finding {}.", finding.getId());
                }
            }
        }

        // 2. Truthful handling: when AI cannot produce a verified diff, do NOT synthesize fake templates
        String title = String.format("Requires Manual Review: %s",
                finding.getTitle() != null ? finding.getTitle() : "Vulnerability");
        String failureReason = (filePath.equals("UNKNOWN"))
                ? "Finding does not have an associated source file path. Manual triage required."
                : "AI reasoning provider (" + provider + ") was unable to synthesize a verifiable patch. Manual remediation required.";

        RemediationCandidate candidate = RemediationCandidate.builder()
                .scanJob(finding.getScanJob())
                .qubeId(finding.getQubeId())
                .finding(finding)
                .baseCommitSha(baseCommit)
                .status(RemediationStatus.REQUIRES_HUMAN_REVIEW)
                .title(title)
                .description(failureReason)
                .filePath(filePath)
                .originalCode("")
                .patchedCode("")
                .unifiedDiff("")
                .rationale(failureReason)
                .patchHash("")
                .modelProvider(provider)
                .modelVersion(defaultModel)
                .verificationStatus(VerificationStatus.NOT_RUN)
                .errorMessage(failureReason)
                .approved(false)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        RemediationCandidate saved = candidateRepository.save(candidate);

        // Record audit event
        auditLogRepository.save(RemediationAuditLog.builder()
                .candidate(saved)
                .action("CANDIDATE_REQUIRES_REVIEW")
                .message("Automated AI patch could not be synthesized: " + failureReason)
                .detailsJson(String.format("{\"provider\":\"%s\",\"file\":\"%s\",\"status\":\"REQUIRES_HUMAN_REVIEW\"}",
                        provider, filePath))
                .createdAt(Instant.now())
                .build());

        return mapToDTO(saved, qube != null ? qube.getName() : "Qube");
    }

    private String computeSha256(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            return Integer.toHexString(input.hashCode());
        }
    }

    private void supersedePreviousCandidates(UUID findingId) {
        if (findingId == null || candidateRepository == null) return;
        try {
            List<RemediationCandidate> oldList = candidateRepository.findByFindingIdOrderByCreatedAtDesc(findingId);
            for (RemediationCandidate old : oldList) {
                if (old.getStatus() != RemediationStatus.CANCELLED) {
                    old.setStatus(RemediationStatus.CANCELLED);
                    candidateRepository.save(old);
                }
            }
        } catch (Exception ex) {
            log.warn("Failed to supersede previous candidates for finding {}: {}", findingId, ex.getMessage());
        }
    }

    private String extractFileName(String path) {
        if (path == null) return "file";
        int lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
        return lastSlash >= 0 ? path.substring(lastSlash + 1) : path;
    }

    private RemediationCandidateDTO mapToDTO(RemediationCandidate entity, String qubeName) {
        return RemediationCandidateDTO.builder()
                .id(entity.getId())
                .scanJobId(entity.getScanJob() != null ? entity.getScanJob().getId() : null)
                .qubeId(entity.getQubeId())
                .qubeName(qubeName)
                .findingId(entity.getFinding() != null ? entity.getFinding().getId() : null)
                .findingTitle(entity.getFinding() != null ? entity.getFinding().getTitle() : null)
                .findingSeverity(entity.getFinding() != null && entity.getFinding().getSeverity() != null ? entity.getFinding().getSeverity().name() : "MEDIUM")
                .ruleId(entity.getFinding() != null ? entity.getFinding().getRuleId() : null)
                .cve(entity.getFinding() != null ? entity.getFinding().getCve() : null)
                .baseCommitSha(entity.getBaseCommitSha())
                .status(entity.getStatus())
                .title(entity.getTitle())
                .description(entity.getDescription())
                .filePath(entity.getFilePath())
                .originalCode(entity.getOriginalCode())
                .patchedCode(entity.getPatchedCode())
                .unifiedDiff(entity.getUnifiedDiff())
                .rationale(entity.getRationale())
                .patchHash(entity.getPatchHash())
                .modelProvider(entity.getModelProvider())
                .modelVersion(entity.getModelVersion())
                .verificationStatus(entity.getVerificationStatus())
                .verificationEvidenceJson(entity.getVerificationEvidenceJson())
                .verificationLogs(entity.getVerificationLogs())
                .approved(entity.getApproved())
                .approvedAt(entity.getApprovedAt())
                .approvedBy(entity.getApprovedBy())
                .rejectionReason(entity.getRejectionReason())
                .branchName(entity.getBranchName())
                .commitSha(entity.getCommitSha())
                .pullRequestNumber(entity.getPullRequestNumber())
                .pullRequestUrl(entity.getPullRequestUrl())
                .errorMessage(entity.getErrorMessage())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}

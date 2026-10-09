package net.jqube.server.services.remediation.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.*;
import net.jqube.server.enums.QubeRoles;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.enums.VerificationStatus;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.qube.QubeMember;
import net.jqube.server.models.remediation.RemediationAuditLog;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.AIRemediationAgent;
import net.jqube.server.services.remediation.GitAutomationService;
import net.jqube.server.services.remediation.PatchVerificationService;
import net.jqube.server.services.remediation.RemediationService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class RemediationServiceImpl implements RemediationService {

    private final RemediationCandidateRepository candidateRepository;
    private final RemediationAuditLogRepository auditLogRepository;
    private final ScanFindingRepository findingRepository;
    private final ScanJobRepository scanJobRepository;
    private final QubeRepository qubeRepository;
    private final QubeMemberRepository qubeMemberRepository;
    private final UserRepository userRepository;
    private final AIRemediationAgent aiRemediationAgent;
    private final PatchVerificationService patchVerificationService;
    private final GitAutomationService gitAutomationService;

    @Override
    @Transactional
    public RemediationCandidateDTO generatePatch(GeneratePatchRequestDTO request, String username) {
        User user = getUser(username);
        ScanFinding finding = findingRepository.findById(request.findingId())
                .orElseThrow(() -> new IllegalArgumentException("Scan finding not found: " + request.findingId()));

        Qube qube = qubeRepository.findById(finding.getQubeId())
                .orElseThrow(() -> new QubeNotFoundException("Associated Qube not found: " + finding.getQubeId()));

        checkQubeAccess(user, qube.getId());

        log.info("Generating candidate remediation patch for finding {} in qube {}", finding.getId(), qube.getName());

        RemediationCandidateDTO candidateDTO = aiRemediationAgent.generateCandidatePatch(
                finding,
                qube,
                request.instructionOverride(),
                request.modelProvider()
        );

        recordAuditLog(
                candidateDTO.id(),
                "PATCH_GENERATED",
                user.getId(),
                "Remediation patch candidate generated for " + finding.getTitle() + " on file " + candidateDTO.filePath()
        );

        return candidateDTO;
    }

    @Override
    @Transactional(readOnly = true)
    public RemediationCandidateDTO getCandidate(UUID id, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(id);
        checkQubeAccess(user, candidate.getQubeId());
        Qube qube = qubeRepository.findById(candidate.getQubeId()).orElse(null);
        return mapToDTO(candidate, qube != null ? qube.getName() : "Unknown Qube");
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationCandidateDTO> getCandidatesByScan(UUID scanJobId, String username) {
        User user = getUser(username);
        ScanJob scanJob = scanJobRepository.findById(scanJobId)
                .orElseThrow(() -> new IllegalArgumentException("Scan job not found: " + scanJobId));
        checkQubeAccess(user, scanJob.getQubeId());

        List<RemediationCandidate> candidates = candidateRepository.findByScanJobIdOrderByCreatedAtDesc(scanJobId);
        Qube qube = qubeRepository.findById(scanJob.getQubeId()).orElse(null);
        String qubeName = qube != null ? qube.getName() : "Qube";
        return candidates.stream().map(c -> mapToDTO(c, qubeName)).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationCandidateDTO> getCandidatesByQube(UUID qubeId, String username) {
        User user = getUser(username);
        checkQubeAccess(user, qubeId);
        Qube qube = qubeRepository.findById(qubeId)
                .orElseThrow(() -> new QubeNotFoundException("Qube not found: " + qubeId));

        List<RemediationCandidate> candidates = candidateRepository.findByQubeIdOrderByCreatedAtDesc(qubeId);
        return candidates.stream().map(c -> mapToDTO(c, qube.getName())).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public RemediationCandidateDTO getCandidateByFinding(UUID findingId, String username) {
        User user = getUser(username);
        Optional<RemediationCandidate> opt = candidateRepository.findFirstByFindingIdOrderByCreatedAtDesc(findingId);
        if (opt.isEmpty()) {
            return null;
        }
        RemediationCandidate candidate = opt.get();
        checkQubeAccess(user, candidate.getQubeId());
        Qube qube = qubeRepository.findById(candidate.getQubeId()).orElse(null);
        return mapToDTO(candidate, qube != null ? qube.getName() : "Unknown Qube");
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, String> getCandidateDiff(UUID id, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(id);
        checkQubeAccess(user, candidate.getQubeId());

        return Map.of(
                "filePath", candidate.getFilePath() != null ? candidate.getFilePath() : "",
                "originalCode", candidate.getOriginalCode() != null ? candidate.getOriginalCode() : "",
                "patchedCode", candidate.getPatchedCode() != null ? candidate.getPatchedCode() : "",
                "unifiedDiff", candidate.getUnifiedDiff() != null ? candidate.getUnifiedDiff() : "",
                "patchHash", candidate.getPatchHash() != null ? candidate.getPatchHash() : ""
        );
    }

    @Override
    @Transactional
    public VerificationResultDTO verifyCandidate(UUID id, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(id);
        checkQubeAccess(user, candidate.getQubeId());

        log.info("Executing Evidence Gate verification for candidate patch {}", id);
        candidate.setStatus(RemediationStatus.VERIFYING);
        candidate.setVerificationStatus(VerificationStatus.RUNNING);
        candidateRepository.save(candidate);

        VerificationResultDTO result = patchVerificationService.verifyCandidatePatch(candidate);

        recordAuditLog(
                candidate.getId(),
                "VERIFICATION_COMPLETED",
                user.getId(),
                "Verification result: " + result.status() + " with " + result.checks().size() + " evidence checks."
        );

        return result;
    }

    @Override
    @Transactional
    public RemediationCandidateDTO approveCandidate(UUID id, ApprovePatchRequestDTO request, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(id);
        checkQubeAccess(user, candidate.getQubeId());

        if (candidate.getVerificationStatus() != VerificationStatus.PASSED) {
            log.warn("Patch candidate {} is not yet verified passed (current: {}). Auto-triggering verification.",
                    id, candidate.getVerificationStatus());
            patchVerificationService.verifyCandidatePatch(candidate);
        }

        candidate.setApproved(true);
        candidate.setApprovedAt(Instant.now());
        candidate.setApprovedBy(user.getId());
        candidate.setStatus(RemediationStatus.APPROVED);
        candidate.setRejectionReason(null);
        RemediationCandidate saved = candidateRepository.save(candidate);

        recordAuditLog(
                saved.getId(),
                "PATCH_APPROVED",
                user.getId(),
                "Candidate patch approved by user " + username + (request != null && request.notes() != null ? " Notes: " + request.notes() : "")
        );

        Qube qube = qubeRepository.findById(saved.getQubeId()).orElse(null);
        return mapToDTO(saved, qube != null ? qube.getName() : "Unknown Qube");
    }

    @Override
    @Transactional
    public RemediationCandidateDTO rejectCandidate(UUID id, RejectPatchRequestDTO request, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(id);
        checkQubeAccess(user, candidate.getQubeId());

        candidate.setApproved(false);
        candidate.setStatus(RemediationStatus.REJECTED);
        candidate.setRejectionReason(request != null ? request.reason() : "Rejected by user");
        RemediationCandidate saved = candidateRepository.save(candidate);

        recordAuditLog(
                saved.getId(),
                "PATCH_REJECTED",
                user.getId(),
                "Candidate patch rejected. Reason: " + candidate.getRejectionReason()
        );

        Qube qube = qubeRepository.findById(saved.getQubeId()).orElse(null);
        return mapToDTO(saved, qube != null ? qube.getName() : "Unknown Qube");
    }

    @Override
    @Transactional
    public PullRequestResponseDTO createPullRequest(UUID id, CreatePullRequestRequestDTO request, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(id);
        checkQubeAccess(user, candidate.getQubeId());

        log.info("Creating pull request for candidate {} by user {}", id, username);
        PullRequestResponseDTO prResponse = gitAutomationService.createRemediationPullRequest(candidate, request, user);

        recordAuditLog(
                candidate.getId(),
                "PR_CREATED",
                user.getId(),
                "Pull request #" + prResponse.pullRequestNumber() + " created on branch " + prResponse.branchName() + " URL: " + prResponse.pullRequestUrl()
        );

        return prResponse;
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationCandidateDTO> getRemediationHistory(String username) {
        User user = getUser(username);
        List<UUID> accessibleQubeIds = getAccessibleQubeIds(user);
        if (accessibleQubeIds.isEmpty()) {
            return List.of();
        }

        List<RemediationCandidate> candidates = candidateRepository.findByQubeIdInOrderByCreatedAtDesc(accessibleQubeIds);
        Map<UUID, String> qubeNames = loadQubeNameMap(accessibleQubeIds);

        return candidates.stream()
                .map(c -> mapToDTO(c, qubeNames.getOrDefault(c.getQubeId(), "Qube")))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationCandidateDTO> getPullRequests(String username) {
        User user = getUser(username);
        List<UUID> accessibleQubeIds = getAccessibleQubeIds(user);
        if (accessibleQubeIds.isEmpty()) {
            return List.of();
        }

        List<RemediationCandidate> candidates = candidateRepository
                .findByQubeIdInAndPullRequestNumberIsNotNullOrderByCreatedAtDesc(accessibleQubeIds);
        Map<UUID, String> qubeNames = loadQubeNameMap(accessibleQubeIds);

        return candidates.stream()
                .map(c -> mapToDTO(c, qubeNames.getOrDefault(c.getQubeId(), "Qube")))
                .toList();
    }

    private User getUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new SecurityException("Authenticated user not found: " + username));
    }

    private RemediationCandidate getCandidateEntity(UUID id) {
        return candidateRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Remediation candidate not found: " + id));
    }

    private void checkQubeAccess(User user, UUID qubeId) {
        boolean isAdmin = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "ROLE_ADMIN".equals(r.getName()) || "ADMIN".equals(r.getName()));
        if (isAdmin) {
            return;
        }

        boolean isMember = qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(qubeId, user.getId()).isPresent();
        if (!isMember) {
            throw new AccessDeniedException("You do not have permission to access resources for Qube: " + qubeId);
        }
    }

    private List<UUID> getAccessibleQubeIds(User user) {
        boolean isAdmin = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "ROLE_ADMIN".equals(r.getName()) || "ADMIN".equals(r.getName()));
        if (isAdmin) {
            return qubeRepository.findAll().stream().map(Qube::getId).toList();
        }
        return qubeMemberRepository.findAllByUserIdAndActiveTrue(user.getId())
                .stream()
                .map(m -> m.getQube().getId())
                .toList();
    }

    private Map<UUID, String> loadQubeNameMap(List<UUID> qubeIds) {
        Map<UUID, String> map = new HashMap<>();
        qubeRepository.findAllById(qubeIds).forEach(q -> map.put(q.getId(), q.getName()));
        return map;
    }

    private void recordAuditLog(UUID candidateId, String action, UUID actorId, String message) {
        try {
            RemediationCandidate candidate = candidateRepository.findById(candidateId).orElse(null);
            if (candidate == null) return;
            RemediationAuditLog auditLog = RemediationAuditLog.builder()
                    .candidate(candidate)
                    .action(action)
                    .actorId(actorId)
                    .message(message)
                    .createdAt(Instant.now())
                    .build();
            auditLogRepository.save(auditLog);
        } catch (Exception ex) {
            log.warn("Failed to record remediation audit log: {}", ex.getMessage());
        }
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

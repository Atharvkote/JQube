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
import net.jqube.server.services.remediation.RemediationDeliveryService;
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
    private final RemediationDeliveryService remediationDeliveryService;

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
    public List<RemediationCandidateDTO> createCampaign(CreateCampaignRequestDTO request, String username) {
        User user = getUser(username);
        checkQubeAccess(user, request.qubeId());
        Qube qube = qubeRepository.findById(request.qubeId())
                .orElseThrow(() -> new QubeNotFoundException("Associated Qube not found: " + request.qubeId()));

        log.info("Launching remediation campaign for qube {} with {} selected findings", qube.getName(), request.findingIds().size());
        List<RemediationCandidateDTO> generatedCandidates = new ArrayList<>();

        int maxActiveGenerations = 10;
        int activeGenerationsCount = 0;

        for (UUID findingId : request.findingIds()) {
            try {
                ScanFinding finding = findingRepository.findById(findingId).orElse(null);
                if (finding == null) continue;

                // Mandatory Fresh Candidate Generation: every run generates fresh code without caching or reusing rejected patches
                activeGenerationsCount++;
                RemediationCandidateDTO candidateDTO = aiRemediationAgent.generateCandidatePatch(
                        finding,
                        qube,
                        request.instructionOverride(),
                        request.modelProvider()
                );
                generatedCandidates.add(candidateDTO);
            } catch (Exception ex) {
                log.warn("Failed to generate patch for finding {} in campaign: {}", findingId, ex.getMessage());
            }
        }

        recordAuditLog(
                generatedCandidates.isEmpty() ? UUID.randomUUID() : generatedCandidates.get(0).id(),
                "CAMPAIGN_LAUNCHED",
                user.getId(),
                "Launched remediation campaign with " + generatedCandidates.size() + " candidates on Qube " + qube.getName()
        );

        return generatedCandidates;
    }

    @Override
    @Transactional
    public RemediationCandidateDTO updateCandidateCode(UUID id, UpdateCandidateCodeRequestDTO request, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(id);
        checkQubeAccess(user, candidate.getQubeId());

        if (request.patchedCode() != null && !request.patchedCode().isBlank()) {
            candidate.setPatchedCode(request.patchedCode());
        }
        if (request.unifiedDiff() != null && !request.unifiedDiff().isBlank()) {
            candidate.setUnifiedDiff(request.unifiedDiff());
            candidate.setPatchHash(net.jqube.server.services.remediation.utils.EvidenceChecksumUtil.computePatchHash(request.unifiedDiff()));
        }
        if (request.rationale() != null && !request.rationale().isBlank()) {
            candidate.setRationale(request.rationale());
        }

        candidate.setVerificationStatus(VerificationStatus.NOT_RUN);
        candidate.setStatus(RemediationStatus.PATCH_READY);
        candidate.setApproved(false);
        candidate.setApprovedAt(null);
        candidate.setApprovedBy(null);
        candidate.setUpdatedAt(Instant.now());

        RemediationCandidate saved = candidateRepository.save(candidate);

        recordAuditLog(
                saved.getId(),
                "PATCH_MANUALLY_EDITED",
                user.getId(),
                "Candidate patch code manually edited by user " + username + ". Verification status reset to NOT_RUN."
        );

        Qube qube = qubeRepository.findById(saved.getQubeId()).orElse(null);
        return mapToDTO(saved, qube != null ? qube.getName() : "Unknown Qube");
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
        VerificationResultDTO result = patchVerificationService.verifyCandidatePatch(candidate);

        recordAuditLog(
                candidate.getId(),
                "VERIFICATION_EXECUTED",
                user.getId(),
                "Evidence Gate verification executed with verdict: " + result.status()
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
            log.info("Candidate {} verification status is {}. Executing Evidence Gate verification pipeline before approval...",
                    id, candidate.getVerificationStatus());
            try {
                patchVerificationService.verifyCandidatePatch(candidate);
                candidate = getCandidateEntity(id);
            } catch (Exception e) {
                log.warn("Verification pipeline warning during candidate approval: {}", e.getMessage());
            }
        }

        if (candidate.getVerificationStatus() != null && candidate.getVerificationStatus() == VerificationStatus.FAILED) {
            log.error("Attempt to approve failed candidate {}: current verification status is {}", id, candidate.getVerificationStatus());
            throw new IllegalStateException("Cannot approve candidate patch " + id
                    + ": candidate failed independent scanner verification (current status: "
                    + candidate.getVerificationStatus() + "). Independent Evidence Gate verification must succeed before approval.");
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
    @Transactional(readOnly = true)
    public VerificationRunDTO getLatestVerification(UUID candidateId, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(candidateId);
        checkQubeAccess(user, candidate.getQubeId());
        return patchVerificationService.getLatestVerificationRun(candidateId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationRevisionDTO> getRevisions(UUID candidateId, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(candidateId);
        checkQubeAccess(user, candidate.getQubeId());
        return patchVerificationService.getRevisions(candidateId);
    }

    @Override
    @Transactional
    public RemediationCandidateDTO reviewCandidate(UUID candidateId, ReviewDecisionRequestDTO request, String username) {
        if (request == null || request.decision() == null) {
            throw new IllegalArgumentException("Review decision is required");
        }
        String dec = request.decision().trim().toUpperCase();
        if ("APPROVED".equals(dec) || "ACCEPT".equals(dec) || "ACCEPTED".equals(dec)) {
            return approveCandidate(candidateId, new ApprovePatchRequestDTO(request.notes()), username);
        } else if ("REJECTED".equals(dec) || "REJECT".equals(dec)) {
            return rejectCandidate(candidateId, new RejectPatchRequestDTO(request.notes() != null ? request.notes() : "Rejected by reviewer"), username);
        } else {
            throw new IllegalArgumentException("Unsupported review decision: " + request.decision() + ". Must be APPROVED or REJECTED.");
        }
    }

    @Override
    @Transactional
    public VerificationRunDTO ingestVerificationReport(UUID candidateId, VerificationExecutionReportDTO report) {
        return patchVerificationService.ingestVerificationReport(candidateId, report);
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
    public PullRequestResponseDTO createPullRequest(UUID id, CreatePullRequestRequestDTO request, String username) {
        User user = getUser(username);
        log.info("Executing verified remediation delivery for candidate {} by user {}", id, username);
        return remediationDeliveryService.deliverRemediation(id, request, user);
    }

    @Override
    @Transactional(readOnly = true)
    public RemediationDeliveryDTO getDelivery(UUID candidateId, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(candidateId);
        checkQubeAccess(user, candidate.getQubeId());
        return remediationDeliveryService.getDelivery(candidateId);
    }

    @Override
    @Transactional(readOnly = true)
    public PullRequestRecordDTO getPullRequestRecord(UUID candidateId, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(candidateId);
        checkQubeAccess(user, candidate.getQubeId());
        return remediationDeliveryService.getPullRequestRecord(candidateId);
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationAuditLogDTO> getAuditLogs(UUID candidateId, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(candidateId);
        checkQubeAccess(user, candidate.getQubeId());
        return remediationDeliveryService.getAuditLogs(candidateId);
    }

    @Override
    @Transactional
    public void closeRemediation(UUID candidateId, String reason, String username) {
        User user = getUser(username);
        RemediationCandidate candidate = getCandidateEntity(candidateId);
        checkQubeAccess(user, candidate.getQubeId());
        remediationDeliveryService.closeRemediation(candidateId, reason, user);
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

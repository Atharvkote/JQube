package net.jqube.server.services.remediation.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.*;
import net.jqube.server.enums.CampaignStatus;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.exceptions.qube.AccessDeniedException;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.exceptions.shared.UserNotFoundException;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.remediation.*;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.AIRemediationAgent;
import net.jqube.server.services.remediation.GitAutomationService;
import net.jqube.server.services.remediation.PatchVerificationService;
import net.jqube.server.services.remediation.RemediationCampaignService;
import net.jqube.server.services.remediation.utils.EvidenceChecksumUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class RemediationCampaignServiceImpl implements RemediationCampaignService {

    private final RemediationCampaignRepository campaignRepository;
    private final RemediationCampaignFindingRepository campaignFindingRepository;
    private final RemediationCampaignChangeRepository campaignChangeRepository;
    private final RemediationCampaignJobRepository campaignJobRepository;
    private final RemediationCampaignEvidenceRepository campaignEvidenceRepository;
    private final RemediationCandidateRepository candidateRepository;
    private final ScanFindingRepository findingRepository;
    private final QubeRepository qubeRepository;
    private final QubeMemberRepository qubeMemberRepository;
    private final UserRepository userRepository;
    private final AIRemediationAgent aiRemediationAgent;
    private final PatchVerificationService patchVerificationService;
    private final GitAutomationService gitAutomationService;

    @Value("${jqube.ai.ragent.url:http://localhost:8000}")
    private String ragentUrl = "http://localhost:8000";

    @Value("${jqube.ai.ragent.api-key:}")
    private String ragentApiKey = "";

    private final RestTemplate restTemplate = new RestTemplate();

    @Override
    @Transactional
    public RemediationCampaignDTO createCampaign(CreateCampaignRequestDTO request, String username) {
        User user = getUser(username);
        checkQubeAccess(user, request.qubeId());

        Qube qube = qubeRepository.findById(request.qubeId())
                .orElseThrow(() -> new QubeNotFoundException("Associated Qube not found: " + request.qubeId()));

        List<ScanFinding> findings = findingRepository.findAllById(request.findingIds());
        if (findings.isEmpty()) {
            throw new IllegalArgumentException("No valid findings found for the provided IDs.");
        }

        // Validate that all findings belong to the target Qube
        for (ScanFinding f : findings) {
            if (!request.qubeId().equals(f.getQubeId())) {
                throw new IllegalArgumentException("Finding " + f.getId() + " does not belong to Qube " + request.qubeId());
            }
        }

        String baseCommitSha = request.baseCommitSha();
        if (baseCommitSha == null || baseCommitSha.isBlank()) {
            baseCommitSha = findings.stream()
                    .map(ScanFinding::getScanJob)
                    .filter(Objects::nonNull)
                    .map(job -> job.getCommitSha())
                    .filter(Objects::nonNull)
                    .findFirst()
                    .orElse("HEAD");
        }

        String targetBranch = request.targetBranch();
        if (targetBranch == null || targetBranch.isBlank()) {
            targetBranch = qube.getTargetBranch() != null ? qube.getTargetBranch() : qube.getDefaultBranch();
        }

        String campaignName = request.campaignName() != null && !request.campaignName().isBlank()
                ? request.campaignName()
                : "Security Remediation Campaign — " + qube.getName();

        RemediationCampaign campaign = RemediationCampaign.builder()
                .qubeId(qube.getId())
                .campaignName(campaignName)
                .repositoryOwner(qube.getRepositoryOwner())
                .repositoryName(qube.getRepositoryName())
                .baseCommitSha(baseCommitSha)
                .targetBranch(targetBranch)
                .status(CampaignStatus.DRAFT)
                .policyDecision(PolicyDecision.REQUIRES_HUMAN_REVIEW)
                .totalFindings(findings.size())
                .successfulFindings(0)
                .failedFindings(0)
                .unresolvedFindings(0)
                .createdBy(user.getId())
                .startedAt(Instant.now())
                .build();

        RemediationCampaign savedCampaign = campaignRepository.save(campaign);

        // Associate findings with campaign
        List<RemediationCampaignFinding> campaignFindings = new ArrayList<>();
        for (ScanFinding f : findings) {
            RemediationCampaignFinding cf = RemediationCampaignFinding.builder()
                    .campaign(savedCampaign)
                    .finding(f)
                    .status("QUEUED")
                    .build();
            campaignFindings.add(campaignFindingRepository.save(cf));
        }

        // Generate patches across the campaign
        return executeCampaignGeneration(savedCampaign, campaignFindings, qube, user, request.instructionOverride(), request.modelProvider());
    }

    private RemediationCampaignDTO executeCampaignGeneration(
            RemediationCampaign campaign,
            List<RemediationCampaignFinding> campaignFindings,
            Qube qube,
            User user,
            String instructionOverride,
            String modelProvider
    ) {
        campaign.setStatus(CampaignStatus.GENERATING);
        campaignRepository.save(campaign);

        int successful = 0;
        int failed = 0;
        int unresolved = 0;

        StringBuilder concatenatedDiffs = new StringBuilder();
        Map<String, RemediationCampaignChange> changesByFile = new HashMap<>();

        // Phase 2: Attempt Coordinated Multi-File Campaign Generation via R-Agent
        boolean ragentCoordinatedSuccess = false;
        if (ragentUrl != null && !ragentUrl.isBlank()) {
            try {
                String genUrl = ragentUrl.replaceAll("/+$", "") + "/api/v1/campaigns/generate";
                List<Map<String, Object>> findingPayloads = new ArrayList<>();
                for (RemediationCampaignFinding cf : campaignFindings) {
                    ScanFinding f = cf.getFinding();
                    Map<String, Object> fp = new HashMap<>();
                    fp.put("finding_id", f.getId().toString());
                    fp.put("rule_id", f.getRuleId() != null ? f.getRuleId() : "Vulnerability");
                    fp.put("title", f.getTitle() != null ? f.getTitle() : "Security Finding");
                    fp.put("description", f.getDescription());
                    fp.put("severity", f.getSeverity() != null ? f.getSeverity().name() : "MEDIUM");
                    fp.put("scanner", f.getToolName() != null ? f.getToolName() : "jqube-scanner");
                    fp.put("file_path", f.getFilePath() != null ? f.getFilePath() : "");
                    fp.put("line_number", f.getLineStart() != null ? f.getLineStart() : 1);
                    fp.put("cve", f.getCve());
                    findingPayloads.add(fp);
                }

                Map<String, Object> reqBody = new HashMap<>();
                reqBody.put("campaign_id", campaign.getId().toString());
                String wsPath = qube.getRepositoryFullName() != null ? qube.getRepositoryFullName() : "/workspace";
                reqBody.put("workspace_path", wsPath);
                reqBody.put("commit_sha", campaign.getBaseCommitSha());
                reqBody.put("findings", findingPayloads);
                reqBody.put("model_provider", modelProvider);

                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                if (ragentApiKey != null && !ragentApiKey.isBlank()) {
                    headers.set("X-API-Key", ragentApiKey);
                }
                HttpEntity<Map<String, Object>> entity = new HttpEntity<>(reqBody, headers);

                Map<?, ?> response = restTemplate.postForObject(genUrl, entity, Map.class);
                if (response != null && response.containsKey("file_changes")) {
                    Object changesObj = response.get("file_changes");
                    if (changesObj instanceof List<?> list && !list.isEmpty()) {
                        log.info("Received coordinated campaign generation response from R-Agent with {} file changes", list.size());
                        Set<String> patchedFilePaths = new HashSet<>();

                        for (Object o : list) {
                            if (o instanceof Map<?, ?> changeMap) {
                                String fPath = changeMap.get("file_path") != null ? String.valueOf(changeMap.get("file_path")) : null;
                                String opType = changeMap.get("operation_type") != null ? String.valueOf(changeMap.get("operation_type")) : "MODIFY";
                                String origHash = changeMap.get("original_content_hash") != null ? String.valueOf(changeMap.get("original_content_hash")) : "";
                                String newHash = changeMap.get("generated_content_hash") != null ? String.valueOf(changeMap.get("generated_content_hash")) : "";
                                String diff = changeMap.get("unified_diff") != null ? String.valueOf(changeMap.get("unified_diff")) : "";

                                if (fPath != null && !fPath.isBlank() && diff != null && !diff.isBlank()) {
                                    patchedFilePaths.add(fPath.replace("\\", "/").toLowerCase());
                                    RemediationCampaignChange ch = RemediationCampaignChange.builder()
                                            .campaign(campaign)
                                            .filePath(fPath)
                                            .changeType(opType.contains("ADD") ? "ADD" : "MODIFY")
                                            .originalContentHash(origHash)
                                            .newContentHash(newHash)
                                            .unifiedDiff(diff)
                                            .patchStatus("READY")
                                            .build();
                                    changesByFile.put(fPath, ch);
                                    concatenatedDiffs.append(diff).append("\n\n");
                                }
                            }
                        }

                        // Map findings to status
                        for (RemediationCampaignFinding cf : campaignFindings) {
                            ScanFinding f = cf.getFinding();
                            String targetNorm = f.getFilePath() != null ? f.getFilePath().replace("\\", "/").toLowerCase() : "";
                            if (patchedFilePaths.contains(targetNorm)) {
                                cf.setStatus("PATCH_READY");
                                successful++;
                            } else {
                                cf.setStatus("REQUIRES_HUMAN_REVIEW");
                                cf.setFailureReason("Target file not modified in coordinated campaign patch set.");
                                unresolved++;
                            }
                            campaignFindingRepository.save(cf);
                        }

                        ragentCoordinatedSuccess = true;
                    }
                }
            } catch (Exception ex) {
                log.warn("R-Agent coordinated campaign generation encountered issue ({}), falling back to candidate loop: {}",
                        ex.getMessage(), ex.toString());
            }
        }

        if (!ragentCoordinatedSuccess) {
            for (RemediationCampaignFinding cf : campaignFindings) {
                ScanFinding finding = cf.getFinding();
                try {
                    RemediationCandidateDTO candidateDTO = aiRemediationAgent.generateCandidatePatch(
                            finding,
                            qube,
                            instructionOverride,
                            modelProvider
                    );

                    if (candidateDTO != null) {
                        RemediationCandidate candidateEntity = candidateRepository.findById(candidateDTO.id()).orElse(null);
                        cf.setCandidate(candidateEntity);

                        if (candidateDTO.status() == RemediationStatus.PATCH_READY &&
                                candidateDTO.unifiedDiff() != null && !candidateDTO.unifiedDiff().isBlank()) {
                            cf.setStatus("PATCH_READY");
                            successful++;

                            concatenatedDiffs.append(candidateDTO.unifiedDiff()).append("\n");

                            String filePath = candidateDTO.filePath() != null ? candidateDTO.filePath() : "UNKNOWN";
                            RemediationCampaignChange change = RemediationCampaignChange.builder()
                                    .campaign(campaign)
                                    .filePath(filePath)
                                    .changeType("MODIFY")
                                    .originalContentHash(EvidenceChecksumUtil.computePatchHash(candidateDTO.originalCode() != null ? candidateDTO.originalCode() : ""))
                                    .newContentHash(EvidenceChecksumUtil.computePatchHash(candidateDTO.patchedCode() != null ? candidateDTO.patchedCode() : ""))
                                    .unifiedDiff(candidateDTO.unifiedDiff())
                                    .patchStatus("READY")
                                    .build();
                            changesByFile.put(filePath, change);
                        } else {
                            cf.setStatus("REQUIRES_HUMAN_REVIEW");
                            cf.setFailureReason(candidateDTO.description());
                            unresolved++;
                        }
                    } else {
                        cf.setStatus("FAILED");
                        cf.setFailureReason("AI provider did not generate a response");
                        failed++;
                    }
                } catch (Exception ex) {
                    log.error("Error generating remediation for finding {}: {}", finding.getId(), ex.getMessage());
                    cf.setStatus("FAILED");
                    cf.setFailureReason(ex.getMessage());
                    failed++;
                }
                campaignFindingRepository.save(cf);
            }
        }

        // Persist campaign changes
        campaignChangeRepository.saveAll(changesByFile.values());

        String unifiedPatch = concatenatedDiffs.toString();
        String patchSetHash = !unifiedPatch.isBlank() ? EvidenceChecksumUtil.computePatchHash(unifiedPatch) : "";

        campaign.setTotalFindings(campaignFindings.size());
        campaign.setSuccessfulFindings(successful);
        campaign.setFailedFindings(failed);
        campaign.setUnresolvedFindings(unresolved);
        campaign.setUnifiedPatch(unifiedPatch);
        campaign.setPatchSetHash(patchSetHash);

        if (successful > 0 && unresolved == 0 && failed == 0) {
            campaign.setStatus(CampaignStatus.PATCH_READY);
        } else if (successful > 0) {
            campaign.setStatus(CampaignStatus.REQUIRES_REVIEW);
        } else {
            campaign.setStatus(CampaignStatus.FAILED);
            campaign.setFailureReason("No verifiable patches could be synthesized for the selected findings.");
        }

        RemediationCampaign saved = campaignRepository.save(campaign);
        return mapToDTO(saved, qube.getName());
    }

    @Override
    @Transactional
    public RemediationCampaignDTO generateCampaignPatches(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        Qube qube = qubeRepository.findById(campaign.getQubeId())
                .orElseThrow(() -> new QubeNotFoundException("Associated Qube not found"));

        List<RemediationCampaignFinding> findings = campaignFindingRepository.findByCampaignId(campaignId);
        return executeCampaignGeneration(campaign, findings, qube, user, null, null);
    }

    @Override
    @Transactional
    public RemediationCampaignDTO triggerCampaignVerification(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        campaign.setStatus(CampaignStatus.VERIFYING);
        campaignRepository.save(campaign);

        List<RemediationCampaignFinding> campaignFindings = campaignFindingRepository.findByCampaignId(campaignId);
        boolean allPassed = true;
        List<RemediationCampaignEvidence> evidenceList = new ArrayList<>();

        for (RemediationCampaignFinding cf : campaignFindings) {
            if (cf.getCandidate() != null) {
                try {
                    VerificationResultDTO result = patchVerificationService.verifyCandidatePatch(cf.getCandidate());
                    boolean passed = result != null && result.status() == net.jqube.server.enums.VerificationStatus.PASSED;
                    if (passed) {
                        cf.setVerificationResult("PASSED");
                        evidenceList.add(RemediationCampaignEvidence.builder()
                                .campaign(campaign)
                                .evidenceType("EVIDENCE_GATE_CHECK")
                                .evidenceReference("Candidate " + cf.getCandidate().getId())
                                .checksum(cf.getCandidate().getPatchHash())
                                .verificationStatus("PASSED")
                                .notes("Verification passed for finding: " + cf.getFinding().getTitle())
                                .build());
                    } else {
                        cf.setVerificationResult("FAILED");
                        allPassed = false;
                        evidenceList.add(RemediationCampaignEvidence.builder()
                                .campaign(campaign)
                                .evidenceType("EVIDENCE_GATE_CHECK")
                                .evidenceReference("Candidate " + cf.getCandidate().getId())
                                .checksum(cf.getCandidate().getPatchHash())
                                .verificationStatus("FAILED")
                                .notes("Verification failed: " + (result != null ? result.policyDecision() : "Unknown"))
                                .build());
                    }
                } catch (Exception e) {
                    log.error("Verification execution failed for candidate {}: {}", cf.getCandidate().getId(), e.getMessage());
                    cf.setVerificationResult("EXECUTION_ERROR");
                    allPassed = false;
                }
                campaignFindingRepository.save(cf);
            }
        }

        campaignEvidenceRepository.saveAll(evidenceList);

        if (allPassed && !campaignFindings.isEmpty()) {
            campaign.setStatus(CampaignStatus.VERIFIED);
            campaign.setPolicyDecision(PolicyDecision.ACCEPTED);
        } else {
            campaign.setStatus(CampaignStatus.REQUIRES_REVIEW);
            campaign.setPolicyDecision(PolicyDecision.REQUIRES_HUMAN_REVIEW);
        }

        RemediationCampaign saved = campaignRepository.save(campaign);
        Qube qube = qubeRepository.findById(campaign.getQubeId()).orElse(null);
        return mapToDTO(saved, qube != null ? qube.getName() : "Qube");
    }

    @Override
    @Transactional
    public RemediationCampaignDTO approveCampaign(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        campaign.setStatus(CampaignStatus.APPROVED);
        campaign.setApprovedBy(user.getId());
        campaign.setPolicyDecision(PolicyDecision.ACCEPTED);

        RemediationCampaign saved = campaignRepository.save(campaign);
        Qube qube = qubeRepository.findById(campaign.getQubeId()).orElse(null);
        return mapToDTO(saved, qube != null ? qube.getName() : "Qube");
    }

    @Override
    @Transactional
    public RemediationCampaignDTO createCampaignPullRequest(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        if (campaign.getStatus() != CampaignStatus.APPROVED && campaign.getStatus() != CampaignStatus.VERIFIED) {
            throw new IllegalStateException("Campaign must be APPROVED or VERIFIED before creating a Pull Request.");
        }

        campaign.setStatus(CampaignStatus.PR_CREATING);
        campaignRepository.save(campaign);

        // Deliver PR via first candidate or aggregated branch
        List<RemediationCampaignFinding> findings = campaignFindingRepository.findByCampaignId(campaignId);
        RemediationCandidate primaryCandidate = findings.stream()
                .map(RemediationCampaignFinding::getCandidate)
                .filter(Objects::nonNull)
                .findFirst()
                .orElse(null);

        if (primaryCandidate != null) {
            try {
                CreatePullRequestRequestDTO prReq = new CreatePullRequestRequestDTO(
                        "fix(security): " + campaign.getCampaignName(),
                        "Automated Multi-Finding Security Remediation Campaign.\n\n" +
                                "Total Findings Remediated: " + campaign.getSuccessfulFindings() + "\n" +
                                "Base Commit SHA: " + campaign.getBaseCommitSha() + "\n" +
                                "Verified Patch Set Hash: " + campaign.getPatchSetHash() + "\n\n" +
                                "Evidence Gate: Verified by JQube Platform.",
                        campaign.getTargetBranch(),
                        null
                );

                PullRequestResponseDTO prRes = gitAutomationService.createRemediationPullRequest(primaryCandidate, prReq, user);
                if (prRes != null && prRes.pullRequestUrl() != null) {
                    campaign.setStatus(CampaignStatus.PR_CREATED);
                    campaign.setPullRequestUrl(prRes.pullRequestUrl());
                    if (prRes.pullRequestNumber() != null) {
                        try {
                            campaign.setPullRequestNumber(Integer.parseInt(prRes.pullRequestNumber()));
                        } catch (NumberFormatException ignored) {}
                    }
                    campaign.setRemediationBranch(prRes.branchName());
                    campaign.setCompletedAt(Instant.now());
                } else {
                    campaign.setStatus(CampaignStatus.PR_FAILED);
                    campaign.setFailureReason("GitHub PR delivery did not return a valid PR URL.");
                }
            } catch (Exception ex) {
                log.error("Failed to create campaign PR: {}", ex.getMessage());
                campaign.setStatus(CampaignStatus.PR_FAILED);
                campaign.setFailureReason(ex.getMessage());
            }
        } else {
            campaign.setStatus(CampaignStatus.PR_FAILED);
            campaign.setFailureReason("No candidate patch available to deliver.");
        }

        RemediationCampaign saved = campaignRepository.save(campaign);
        Qube qube = qubeRepository.findById(campaign.getQubeId()).orElse(null);
        return mapToDTO(saved, qube != null ? qube.getName() : "Qube");
    }

    @Override
    @Transactional(readOnly = true)
    public RemediationCampaignDTO getCampaign(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());
        Qube qube = qubeRepository.findById(campaign.getQubeId()).orElse(null);
        return mapToDTO(campaign, qube != null ? qube.getName() : "Qube");
    }

    @Override
    @Transactional(readOnly = true)
    public List<RemediationCampaignDTO> getCampaignsByQube(UUID qubeId, String username) {
        User user = getUser(username);
        checkQubeAccess(user, qubeId);
        Qube qube = qubeRepository.findById(qubeId).orElse(null);
        String qubeName = qube != null ? qube.getName() : "Qube";

        return campaignRepository.findByQubeIdOrderByCreatedAtDesc(qubeId).stream()
                .map(c -> mapToDTO(c, qubeName))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<CampaignFindingDTO> getCampaignFindings(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        return campaignFindingRepository.findByCampaignId(campaignId).stream()
                .map(cf -> CampaignFindingDTO.builder()
                        .id(cf.getId())
                        .campaignId(campaignId)
                        .findingId(cf.getFinding().getId())
                        .findingTitle(cf.getFinding().getTitle())
                        .severity(cf.getFinding().getSeverity() != null ? cf.getFinding().getSeverity().name() : "MEDIUM")
                        .ruleId(cf.getFinding().getRuleId())
                        .filePath(cf.getFinding().getFilePath())
                        .candidateId(cf.getCandidate() != null ? cf.getCandidate().getId() : null)
                        .status(cf.getStatus())
                        .verificationResult(cf.getVerificationResult())
                        .failureReason(cf.getFailureReason())
                        .createdAt(cf.getCreatedAt())
                        .build())
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<CampaignChangeDTO> getCampaignChanges(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        return campaignChangeRepository.findByCampaignId(campaignId).stream()
                .map(ch -> CampaignChangeDTO.builder()
                        .id(ch.getId())
                        .campaignId(campaignId)
                        .filePath(ch.getFilePath())
                        .changeType(ch.getChangeType())
                        .originalContentHash(ch.getOriginalContentHash())
                        .newContentHash(ch.getNewContentHash())
                        .unifiedDiff(ch.getUnifiedDiff())
                        .patchStatus(ch.getPatchStatus())
                        .createdAt(ch.getCreatedAt())
                        .build())
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<CampaignEvidenceDTO> getCampaignEvidence(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        return campaignEvidenceRepository.findByCampaignId(campaignId).stream()
                .map(ev -> CampaignEvidenceDTO.builder()
                        .id(ev.getId())
                        .campaignId(campaignId)
                        .verificationRunId(ev.getVerificationRun() != null ? ev.getVerificationRun().getId() : null)
                        .evidenceType(ev.getEvidenceType())
                        .evidenceReference(ev.getEvidenceReference())
                        .checksum(ev.getChecksum())
                        .verificationStatus(ev.getVerificationStatus())
                        .notes(ev.getNotes())
                        .createdAt(ev.getCreatedAt())
                        .build())
                .toList();
    }

    private RemediationCampaign getCampaignEntity(UUID id) {
        return campaignRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Remediation campaign not found: " + id));
    }

    private User getUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new UserNotFoundException("User not found: " + username));
    }

    private void checkQubeAccess(User user, UUID qubeId) {
        boolean isAdmin = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "ROLE_ADMIN".equals(r.getName()) || "ADMIN".equals(r.getName()));
        if (isAdmin) {
            return;
        }

        boolean isMember = qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(qubeId, user.getId()).isPresent();
        if (!isMember) {
            throw new AccessDeniedException("You do not have access to Qube: " + qubeId);
        }
    }

    private RemediationCampaignDTO mapToDTO(RemediationCampaign c, String qubeName) {
        return RemediationCampaignDTO.builder()
                .id(c.getId())
                .qubeId(c.getQubeId())
                .qubeName(qubeName)
                .campaignName(c.getCampaignName())
                .repositoryOwner(c.getRepositoryOwner())
                .repositoryName(c.getRepositoryName())
                .baseCommitSha(c.getBaseCommitSha())
                .targetBranch(c.getTargetBranch())
                .remediationBranch(c.getRemediationBranch())
                .status(c.getStatus())
                .policyDecision(c.getPolicyDecision())
                .failureReason(c.getFailureReason())
                .totalFindings(c.getTotalFindings())
                .successfulFindings(c.getSuccessfulFindings())
                .failedFindings(c.getFailedFindings())
                .unresolvedFindings(c.getUnresolvedFindings())
                .unifiedPatch(c.getUnifiedPatch())
                .patchSetHash(c.getPatchSetHash())
                .pullRequestNumber(c.getPullRequestNumber())
                .pullRequestUrl(c.getPullRequestUrl())
                .createdBy(c.getCreatedBy())
                .approvedBy(c.getApprovedBy())
                .createdAt(c.getCreatedAt())
                .startedAt(c.getStartedAt())
                .completedAt(c.getCompletedAt())
                .updatedAt(c.getUpdatedAt())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getCampaignAnalysis(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        Qube qube = qubeRepository.findById(campaign.getQubeId())
                .orElseThrow(() -> new QubeNotFoundException("Associated Qube not found"));

        List<RemediationCampaignFinding> campaignFindings = campaignFindingRepository.findByCampaignId(campaignId);
        List<Map<String, Object>> findingPayloads = new ArrayList<>();
        for (RemediationCampaignFinding cf : campaignFindings) {
            ScanFinding f = cf.getFinding();
            Map<String, Object> fp = new HashMap<>();
            fp.put("finding_id", f.getId().toString());
            fp.put("rule_id", f.getRuleId() != null ? f.getRuleId() : "Vulnerability");
            fp.put("title", f.getTitle() != null ? f.getTitle() : "Security Finding");
            fp.put("description", f.getDescription());
            fp.put("severity", f.getSeverity() != null ? f.getSeverity().name() : "MEDIUM");
            fp.put("scanner", f.getToolName() != null ? f.getToolName() : "jqube-scanner");
            fp.put("file_path", f.getFilePath() != null ? f.getFilePath() : "");
            fp.put("line_number", f.getLineStart() != null ? f.getLineStart() : 1);
            fp.put("cve", f.getCve());
            findingPayloads.add(fp);
        }

        if (ragentUrl != null && !ragentUrl.isBlank()) {
            try {
                String url = ragentUrl.replaceAll("/+$", "") + "/api/v1/campaigns/analyze";
                Map<String, Object> reqBody = new HashMap<>();
                reqBody.put("campaign_id", campaign.getId().toString());
                String wsPath = qube.getRepositoryFullName() != null ? qube.getRepositoryFullName() : "/workspace";
                reqBody.put("workspace_path", wsPath);
                reqBody.put("commit_sha", campaign.getBaseCommitSha());
                reqBody.put("findings", findingPayloads);

                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                if (ragentApiKey != null && !ragentApiKey.isBlank()) {
                    headers.set("X-API-Key", ragentApiKey);
                }
                HttpEntity<Map<String, Object>> entity = new HttpEntity<>(reqBody, headers);
                Map<?, ?> res = restTemplate.postForObject(url, entity, Map.class);
                if (res != null) {
                    Map<String, Object> safeRes = new HashMap<>();
                    res.forEach((k, v) -> safeRes.put(String.valueOf(k), v));
                    return safeRes;
                }
            } catch (Exception ex) {
                log.warn("Error calling R-Agent campaign analysis: {}", ex.getMessage());
            }
        }

        // Fallback response
        Map<String, Object> fallback = new HashMap<>();
        fallback.put("campaign_id", campaign.getId().toString());
        fallback.put("total_findings", campaignFindings.size());
        fallback.put("shared_remediation_opportunities", List.of("Automated multi-file campaign remediation available"));
        return fallback;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getCampaignPlan(UUID campaignId, String username) {
        User user = getUser(username);
        RemediationCampaign campaign = getCampaignEntity(campaignId);
        checkQubeAccess(user, campaign.getQubeId());

        Qube qube = qubeRepository.findById(campaign.getQubeId())
                .orElseThrow(() -> new QubeNotFoundException("Associated Qube not found"));

        List<RemediationCampaignFinding> campaignFindings = campaignFindingRepository.findByCampaignId(campaignId);
        List<Map<String, Object>> findingPayloads = new ArrayList<>();
        for (RemediationCampaignFinding cf : campaignFindings) {
            ScanFinding f = cf.getFinding();
            Map<String, Object> fp = new HashMap<>();
            fp.put("finding_id", f.getId().toString());
            fp.put("rule_id", f.getRuleId() != null ? f.getRuleId() : "Vulnerability");
            fp.put("title", f.getTitle() != null ? f.getTitle() : "Security Finding");
            fp.put("description", f.getDescription());
            fp.put("severity", f.getSeverity() != null ? f.getSeverity().name() : "MEDIUM");
            fp.put("scanner", f.getToolName() != null ? f.getToolName() : "jqube-scanner");
            fp.put("file_path", f.getFilePath() != null ? f.getFilePath() : "");
            fp.put("line_number", f.getLineStart() != null ? f.getLineStart() : 1);
            fp.put("cve", f.getCve());
            findingPayloads.add(fp);
        }

        if (ragentUrl != null && !ragentUrl.isBlank()) {
            try {
                String url = ragentUrl.replaceAll("/+$", "") + "/api/v1/campaigns/plan";
                Map<String, Object> reqBody = new HashMap<>();
                reqBody.put("campaign_id", campaign.getId().toString());
                String wsPath = qube.getRepositoryFullName() != null ? qube.getRepositoryFullName() : "/workspace";
                reqBody.put("workspace_path", wsPath);
                reqBody.put("commit_sha", campaign.getBaseCommitSha());
                reqBody.put("findings", findingPayloads);

                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                if (ragentApiKey != null && !ragentApiKey.isBlank()) {
                    headers.set("X-API-Key", ragentApiKey);
                }
                HttpEntity<Map<String, Object>> entity = new HttpEntity<>(reqBody, headers);
                Map<?, ?> res = restTemplate.postForObject(url, entity, Map.class);
                if (res != null) {
                    Map<String, Object> safeRes = new HashMap<>();
                    res.forEach((k, v) -> safeRes.put(String.valueOf(k), v));
                    return safeRes;
                }
            } catch (Exception ex) {
                log.warn("Error calling R-Agent campaign plan: {}", ex.getMessage());
            }
        }

        Map<String, Object> fallback = new HashMap<>();
        fallback.put("campaign_id", campaign.getId().toString());
        fallback.put("summary", "Remediation plan for campaign: " + campaign.getCampaignName());
        fallback.put("overall_risk", "MEDIUM");
        return fallback;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getRepositoryFingerprint(UUID qubeId, String username) {
        User user = getUser(username);
        checkQubeAccess(user, qubeId);

        Qube qube = qubeRepository.findById(qubeId)
                .orElseThrow(() -> new QubeNotFoundException("Associated Qube not found"));

        if (ragentUrl != null && !ragentUrl.isBlank()) {
            try {
                String wsPath = qube.getRepositoryFullName() != null ? qube.getRepositoryFullName() : "/workspace";
                String url = ragentUrl.replaceAll("/+$", "") + "/api/v1/repository/fingerprint?workspace_path=" + wsPath;

                HttpHeaders headers = new HttpHeaders();
                if (ragentApiKey != null && !ragentApiKey.isBlank()) {
                    headers.set("X-API-Key", ragentApiKey);
                }
                HttpEntity<Void> entity = new HttpEntity<>(headers);
                Map<?, ?> res = restTemplate.getForObject(url, Map.class);
                if (res != null) {
                    Map<String, Object> safeRes = new HashMap<>();
                    res.forEach((k, v) -> safeRes.put(String.valueOf(k), v));
                    return safeRes;
                }
            } catch (Exception ex) {
                log.warn("Error calling R-Agent repository fingerprint: {}", ex.getMessage());
            }
        }

        Map<String, Object> fallback = new HashMap<>();
        fallback.put("repository_name", qube.getName());
        fallback.put("status", "AVAILABLE");
        return fallback;
    }
}

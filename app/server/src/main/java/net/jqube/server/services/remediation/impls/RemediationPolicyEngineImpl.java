package net.jqube.server.services.remediation.impls;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.enums.EvidenceCheckType;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.models.remediation.PolicyException;
import net.jqube.server.models.remediation.RemediationRevision;
import net.jqube.server.models.remediation.SecurityPolicy;
import net.jqube.server.models.remediation.VerificationEvidence;
import net.jqube.server.models.remediation.VerificationRun;
import net.jqube.server.repositories.PolicyExceptionRepository;
import net.jqube.server.repositories.SecurityPolicyRepository;
import net.jqube.server.services.remediation.RemediationPolicyEngine;
import net.jqube.server.services.remediation.utils.EvidenceChecksumUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
public class RemediationPolicyEngineImpl implements RemediationPolicyEngine {

    private final ObjectMapper objectMapper;

    @Autowired(required = false)
    private SecurityPolicyRepository securityPolicyRepository;

    @Autowired(required = false)
    private PolicyExceptionRepository policyExceptionRepository;

    @Value("${jqube.remediation.policy.version:1.0.0}")
    private String policyVersion = "1.0.0";

    @Value("${jqube.remediation.policy.require-human-review:true}")
    private boolean defaultRequireHumanReview = true;

    @Value("${jqube.remediation.policy.allow-missing-build:true}")
    private boolean allowMissingBuild = true;

    @Value("${jqube.remediation.policy.allow-missing-tests:true}")
    private boolean allowMissingTests = true;

    @Value("${jqube.remediation.policy.evidence-expiry-days:30}")
    private int defaultEvidenceExpiryDays = 30;

    public RemediationPolicyEngineImpl(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public PolicyEvaluationResult evaluate(RemediationRevision revision, VerificationRun verificationRun) {
        log.info("Evaluating evidence against remediation policy v{} for revision {} and run {}",
                policyVersion, revision.getId(), verificationRun.getId());

        // Resolve active SecurityPolicy for this repository or global fallback
        SecurityPolicy activePolicy = resolveActivePolicy(revision);
        String effectivePolicyVersion = activePolicy != null ? activePolicy.getPolicyVersion() : policyVersion;
        boolean requireHumanReview = activePolicy != null ? activePolicy.getRequireHumanReview() : defaultRequireHumanReview;
        boolean requireBuild = activePolicy != null ? activePolicy.getRequireBuild() : !allowMissingBuild;
        boolean requireTests = activePolicy != null ? activePolicy.getRequireUnitTests() : !allowMissingTests;
        boolean requireRescan = activePolicy != null ? activePolicy.getRequireRescan() : true;
        int expiryDays = activePolicy != null ? activePolicy.getEvidenceExpiryDays() : defaultEvidenceExpiryDays;

        // 1. Revision & Snapshot Identity Validation
        if (!revision.getPatchHash().equalsIgnoreCase(verificationRun.getPatchHash())) {
            log.warn("Policy BLOCKED: Patch hash mismatch. Revision: {}, Run: {}",
                    revision.getPatchHash(), verificationRun.getPatchHash());
            return new PolicyEvaluationResult(
                    PolicyDecision.BLOCKED,
                    "Candidate patch hash does not match revision hash (" + revision.getPatchHash() + " vs " + verificationRun.getPatchHash() + ")",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        if (!revision.getBaseCommitSha().equalsIgnoreCase(verificationRun.getBaseCommitSha())) {
            log.warn("Policy BLOCKED: Base commit SHA mismatch. Revision: {}, Run: {}",
                    revision.getBaseCommitSha(), verificationRun.getBaseCommitSha());
            return new PolicyEvaluationResult(
                    PolicyDecision.BLOCKED,
                    "Base commit SHA does not match revision base commit",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        // 2. Evidence Expiration Evaluation
        if (verificationRun.getStartedAt() != null) {
            long daysOld = Duration.between(verificationRun.getStartedAt(), Instant.now()).toDays();
            if (daysOld > expiryDays) {
                log.warn("Policy EXPIRED: Verification evidence is {} days old (expiry threshold: {} days)", daysOld, expiryDays);
                return new PolicyEvaluationResult(
                        PolicyDecision.EXPIRED,
                        "Verification evidence has expired (" + daysOld + " days old, threshold is " + expiryDays + " days). Re-verification required.",
                        effectivePolicyVersion,
                        false,
                        true
                );
            }
        }

        List<VerificationEvidence> evidenceList = verificationRun.getEvidenceList();
        if (evidenceList == null || evidenceList.isEmpty()) {
            log.warn("Policy INCOMPLETE: No evidence records attached to verification run {}", verificationRun.getId());
            return new PolicyEvaluationResult(
                    PolicyDecision.INCOMPLETE,
                    "Required evidence records are missing entirely from verification run",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        // 3. Evidence Integrity Checksum Recalculation
        String expectedChecksum = EvidenceChecksumUtil.computeChecksum(
                verificationRun.getCandidate() != null ? verificationRun.getCandidate().getId().toString() : revision.getCandidate().getId().toString(),
                verificationRun.getBaseCommitSha(),
                verificationRun.getCandidateSnapshotId(),
                verificationRun.getPatchHash(),
                evidenceList
        );

        if (verificationRun.getEvidenceChecksum() == null ||
                !verificationRun.getEvidenceChecksum().equalsIgnoreCase(expectedChecksum)) {
            log.warn("Policy BLOCKED: Evidence checksum mismatch! Submitted: {}, Recalculated: {}",
                    verificationRun.getEvidenceChecksum(), expectedChecksum);
            return new PolicyEvaluationResult(
                    PolicyDecision.BLOCKED,
                    "Evidence integrity checksum violation: submitted checksum does not match calculated canonical evidence hash",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        Map<EvidenceCheckType, VerificationEvidence> evidenceMap = evidenceList.stream()
                .collect(Collectors.toMap(VerificationEvidence::getCheckType, Function.identity(), (a, b) -> a));

        // 4. Mandatory Syntax & Scope Check
        VerificationEvidence syntaxEvidence = evidenceMap.get(EvidenceCheckType.SYNTAX_SCOPE);
        if (syntaxEvidence == null) {
            return new PolicyEvaluationResult(
                    PolicyDecision.INCOMPLETE,
                    "Mandatory Syntax & Scope validation evidence is missing",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }
        if (syntaxEvidence.getStatus() != EvidenceCheckStatus.PASSED) {
            return new PolicyEvaluationResult(
                    PolicyDecision.FAILED,
                    "Patch syntax or directory scope boundary violation: " + syntaxEvidence.getOutputExcerpt(),
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        // 5. Check for Active Policy Exception (Accepted Risk / False Positive)
        if (revision.getFindingId() != null && policyExceptionRepository != null) {
            Optional<PolicyException> activeExceptionOpt = policyExceptionRepository.findFirstByFindingIdAndStatus(
                    revision.getFindingId(), "ACTIVE");
            if (activeExceptionOpt.isPresent()) {
                PolicyException exception = activeExceptionOpt.get();
                if (!exception.isExpired()) {
                    log.info("Policy Exception ACTIVE for finding {}: type={}, approvedBy={}",
                            revision.getFindingId(), exception.getExceptionType(), exception.getApprovedByUsername());
                    return new PolicyEvaluationResult(
                            PolicyDecision.PASSED,
                            "Finding covered by active policy exception (" + exception.getExceptionType() + "): " + exception.getReason(),
                            effectivePolicyVersion,
                            true,
                            false
                    );
                } else {
                    log.warn("Policy Exception EXPIRED for finding {}", revision.getFindingId());
                    return new PolicyEvaluationResult(
                            PolicyDecision.EXPIRED,
                            "Policy exception for finding expired on " + exception.getExpiresAt() + ". Re-evaluation mandatory.",
                            effectivePolicyVersion,
                            false,
                            true
                    );
                }
            }
        }

        // 6. Security Rescan Check
        if (requireRescan) {
            VerificationEvidence rescanEvidence = evidenceMap.get(EvidenceCheckType.SECURITY_RESCAN);
            if (rescanEvidence == null) {
                return new PolicyEvaluationResult(
                        PolicyDecision.INCOMPLETE,
                        "Mandatory Security Rescan evidence is missing",
                        effectivePolicyVersion,
                        false,
                        false
                );
            }
            if (rescanEvidence.getStatus() == EvidenceCheckStatus.TIMED_OUT ||
                    rescanEvidence.getStatus() == EvidenceCheckStatus.EXECUTION_ERROR ||
                    rescanEvidence.getStatus() == EvidenceCheckStatus.BLOCKED) {
                return new PolicyEvaluationResult(
                        PolicyDecision.BLOCKED,
                        "Security rescan could not complete successfully: " + rescanEvidence.getStatus(),
                        effectivePolicyVersion,
                        false,
                        false
                );
            }
            if (rescanEvidence.getStatus() == EvidenceCheckStatus.FAILED) {
                return new PolicyEvaluationResult(
                        PolicyDecision.FAILED,
                        "Security rescan failed policy check: original vulnerability not resolved or scanner failed",
                        effectivePolicyVersion,
                        false,
                        false
                );
            }

            // Parse summary JSON for security rescan to check target resolution and new findings
            if (rescanEvidence.getResultSummaryJson() == null || rescanEvidence.getResultSummaryJson().isBlank()) {
                return new PolicyEvaluationResult(
                        PolicyDecision.BLOCKED,
                        "Security rescan summary JSON is missing from evidence",
                        effectivePolicyVersion,
                        false,
                        false
                );
            }

            try {
                JsonNode summaryJson = objectMapper.readTree(rescanEvidence.getResultSummaryJson());
                boolean targetResolved = summaryJson.path("targetVulnerabilityResolved").asBoolean(false);
                int newHighOrCritical = summaryJson.path("newCriticalOrHighFindingsCount").asInt(0);

                if (!targetResolved) {
                    return new PolicyEvaluationResult(
                            PolicyDecision.FAILED,
                            "Original target vulnerability remains unresolved after patch application",
                            effectivePolicyVersion,
                            false,
                            false
                    );
                }

                if (newHighOrCritical > 0) {
                    return new PolicyEvaluationResult(
                            PolicyDecision.FAILED,
                            "Candidate patch introduces " + newHighOrCritical + " new Critical/High severity security findings",
                            effectivePolicyVersion,
                            false,
                            false
                    );
                }
            } catch (Exception e) {
                log.warn("Failed to parse security rescan summary JSON: {}", e.getMessage());
                return new PolicyEvaluationResult(
                        PolicyDecision.BLOCKED,
                        "Failed to parse security rescan summary JSON: " + e.getMessage(),
                        effectivePolicyVersion,
                        false,
                        false
                );
            }
        }

        // 7. Root-Cause Verification Check (if present in evidence)
        VerificationEvidence rootCauseEvidence = evidenceMap.get(EvidenceCheckType.ROOT_CAUSE_VERIFICATION);
        if (rootCauseEvidence != null && rootCauseEvidence.getStatus() == EvidenceCheckStatus.FAILED) {
            return new PolicyEvaluationResult(
                    PolicyDecision.FAILED,
                    "Root-cause verification failed: " + rootCauseEvidence.getOutputExcerpt(),
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        // 8. Build Verification Check
        VerificationEvidence buildEvidence = evidenceMap.get(EvidenceCheckType.BUILD_VERIFICATION);
        if (buildEvidence == null) {
            return new PolicyEvaluationResult(
                    PolicyDecision.INCOMPLETE,
                    "Mandatory Build Verification evidence is missing from verification run",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }
        if (buildEvidence.getStatus() == EvidenceCheckStatus.FAILED) {
            return new PolicyEvaluationResult(
                    PolicyDecision.FAILED,
                    "Isolated build failed: candidate patch introduced compilation errors (exit code " + buildEvidence.getExitCode() + ")",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }
        if (buildEvidence.getStatus() == EvidenceCheckStatus.TIMED_OUT ||
                buildEvidence.getStatus() == EvidenceCheckStatus.EXECUTION_ERROR ||
                buildEvidence.getStatus() == EvidenceCheckStatus.BLOCKED) {
            return new PolicyEvaluationResult(
                    PolicyDecision.BLOCKED,
                    "Build verification failed due to infrastructure timeout, execution error, or blocked dependency",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }
        if (requireBuild && (buildEvidence.getStatus() == EvidenceCheckStatus.NOT_CONFIGURED ||
                buildEvidence.getStatus() == EvidenceCheckStatus.NOT_SUPPORTED)) {
            return new PolicyEvaluationResult(
                    PolicyDecision.BLOCKED,
                    "Build system not configured or supported, but policy strictly requires passing build verification",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        // 9. Regression Test Suite Check
        VerificationEvidence testEvidence = evidenceMap.get(EvidenceCheckType.REGRESSION_TESTS);
        if (testEvidence == null) {
            return new PolicyEvaluationResult(
                    PolicyDecision.INCOMPLETE,
                    "Mandatory Regression Test evidence is missing from verification run",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }
        if (testEvidence.getStatus() == EvidenceCheckStatus.FAILED) {
            return new PolicyEvaluationResult(
                    PolicyDecision.FAILED,
                    "Regression test suite failed: candidate patch broke existing test assertions (exit code " + testEvidence.getExitCode() + ")",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }
        if (testEvidence.getStatus() == EvidenceCheckStatus.TIMED_OUT ||
                testEvidence.getStatus() == EvidenceCheckStatus.EXECUTION_ERROR ||
                testEvidence.getStatus() == EvidenceCheckStatus.BLOCKED) {
            return new PolicyEvaluationResult(
                    PolicyDecision.BLOCKED,
                    "Regression test execution timed out, failed to run, or was blocked: " + (testEvidence.getOutputExcerpt() != null ? testEvidence.getOutputExcerpt() : "BLOCKED"),
                    effectivePolicyVersion,
                    false,
                    false
            );
        }
        if (requireTests && (testEvidence.getStatus() == EvidenceCheckStatus.NOT_CONFIGURED ||
                testEvidence.getStatus() == EvidenceCheckStatus.NOT_SUPPORTED)) {
            return new PolicyEvaluationResult(
                    PolicyDecision.BLOCKED,
                    "Regression tests not configured, but policy strictly requires passing test suite",
                    effectivePolicyVersion,
                    false,
                    false
            );
        }

        // 10. Global Check: Verify no evidence check is BLOCKED or FAILED
        for (VerificationEvidence ev : evidenceList) {
            if (ev.getStatus() == EvidenceCheckStatus.BLOCKED ||
                    ev.getStatus() == EvidenceCheckStatus.TIMED_OUT ||
                    ev.getStatus() == EvidenceCheckStatus.EXECUTION_ERROR) {
                return new PolicyEvaluationResult(
                        PolicyDecision.BLOCKED,
                        "Mandatory verification check " + ev.getCheckType() + " is " + ev.getStatus() + ": " + ev.getOutputExcerpt(),
                        effectivePolicyVersion,
                        false,
                        false
                );
            }
            if (ev.getStatus() == EvidenceCheckStatus.FAILED) {
                return new PolicyEvaluationResult(
                        PolicyDecision.FAILED,
                        "Mandatory verification check " + ev.getCheckType() + " failed: " + ev.getOutputExcerpt(),
                        effectivePolicyVersion,
                        false,
                        false
                );
            }
        }

        // 11. All Mandatory Technical Checks Passed
        if (requireHumanReview) {
            return new PolicyEvaluationResult(
                    PolicyDecision.REQUIRES_REVIEW,
                    "All independent verification checks passed. Patch is verified safe, clean-building, and resolves target vulnerability. Enterprise policy requires authorized human review before acceptance.",
                    effectivePolicyVersion,
                    true,
                    true
            );
        } else {
            return new PolicyEvaluationResult(
                    PolicyDecision.PASSED,
                    "All independent verification checks passed and policy allows automated acceptance.",
                    effectivePolicyVersion,
                    true,
                    false
            );
        }
    }

    private SecurityPolicy resolveActivePolicy(RemediationRevision revision) {
        if (securityPolicyRepository == null) return null;
        if (revision.getQubeId() != null) {
            Optional<SecurityPolicy> qubePolicy = securityPolicyRepository.findFirstByQubeIdAndActiveTrue(revision.getQubeId());
            if (qubePolicy.isPresent()) return qubePolicy.get();
        }
        return securityPolicyRepository.findFirstByQubeIdIsNullAndActiveTrue().orElse(null);
    }
}

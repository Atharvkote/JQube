package net.jqube.server.services.remediation;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.enums.EvidenceCheckType;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.remediation.RemediationRevision;
import net.jqube.server.models.remediation.VerificationEvidence;
import net.jqube.server.models.remediation.VerificationRun;
import net.jqube.server.services.remediation.impls.RemediationPolicyEngineImpl;
import net.jqube.server.services.remediation.utils.EvidenceChecksumUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class RemediationPolicyEngineTest {

    private RemediationPolicyEngine policyEngine;
    private ObjectMapper objectMapper;

    private UUID candidateId;
    private String baseCommitSha;
    private String snapshotId;
    private String patchHash;
    private RemediationCandidate candidate;
    private RemediationRevision revision;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        RemediationPolicyEngineImpl engineImpl = new RemediationPolicyEngineImpl(objectMapper);
        ReflectionTestUtils.setField(engineImpl, "policyVersion", "1.0.0");
        ReflectionTestUtils.setField(engineImpl, "defaultRequireHumanReview", true);
        ReflectionTestUtils.setField(engineImpl, "allowMissingBuild", true);
        ReflectionTestUtils.setField(engineImpl, "allowMissingTests", true);
        policyEngine = engineImpl;

        candidateId = UUID.randomUUID();
        baseCommitSha = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
        snapshotId = "snapshot-1234567890abcdef";
        patchHash = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

        candidate = RemediationCandidate.builder()
                .id(candidateId)
                .baseCommitSha(baseCommitSha)
                .patchHash(patchHash)
                .build();

        revision = RemediationRevision.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revisionNumber(1)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .build();
    }

    private List<VerificationEvidence> createPassingEvidenceList(VerificationRun run) {
        List<VerificationEvidence> list = new ArrayList<>();
        list.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.SYNTAX_SCOPE)
                .status(EvidenceCheckStatus.PASSED)
                .toolName("syntax-scope-validator")
                .exitCode(0)
                .outputExcerpt("Syntax and scope valid")
                .resultSummaryJson("{\"valid\":true}")
                .build());

        list.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.BUILD_VERIFICATION)
                .status(EvidenceCheckStatus.PASSED)
                .toolName("javac")
                .exitCode(0)
                .outputExcerpt("Build clean")
                .resultSummaryJson("{\"status\":\"PASSED\"}")
                .build());

        list.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.REGRESSION_TESTS)
                .status(EvidenceCheckStatus.NOT_CONFIGURED)
                .toolName("none")
                .exitCode(0)
                .outputExcerpt("No tests configured")
                .resultSummaryJson("{\"status\":\"NOT_CONFIGURED\"}")
                .build());

        list.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.SECURITY_RESCAN)
                .status(EvidenceCheckStatus.PASSED)
                .toolName("SEMGREP")
                .exitCode(0)
                .outputExcerpt("Target rule neutralized")
                .resultSummaryJson("{\"targetVulnerabilityResolved\":true,\"newFindingsCount\":0,\"newCriticalOrHighFindingsCount\":0}")
                .build());

        return list;
    }

    @Test
    @DisplayName("All passing checks require human review under enterprise policy")
    void testAllChecksPassed_RequiresHumanReview() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .startedAt(Instant.now())
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertTrue(result.decision().requiresReview());
        assertTrue(result.verified());
        assertTrue(result.requiresHumanReview());
        assertTrue(result.decisionReason().contains("All independent verification checks passed"));
    }

    @Test
    @DisplayName("Patch hash mismatch results in BLOCKED")
    void testPatchHashMismatch_ReturnsBlocked() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash("different_hash_111111111111111111111111111111111111111111111111")
                .build();

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.BLOCKED, result.decision());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Candidate patch hash does not match revision hash"));
    }

    @Test
    @DisplayName("Base commit SHA mismatch results in BLOCKED")
    void testBaseCommitMismatch_ReturnsBlocked() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha("different_base_commit_sha_222222222222222222222")
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .build();

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.BLOCKED, result.decision());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Base commit SHA does not match"));
    }

    @Test
    @DisplayName("Checksum tampering results in BLOCKED")
    void testEvidenceChecksumMismatch_ReturnsBlocked() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .evidenceChecksum("tampered_checksum_9999999999999999999999999999999999999999")
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        run.setEvidenceList(evidence);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.BLOCKED, result.decision());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Evidence integrity checksum violation"));
    }

    @Test
    @DisplayName("Syntax or scope validation failure results in REJECTED")
    void testSyntaxScopeFailed_ReturnsRejected() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        // Replace syntax with FAILED
        evidence.removeIf(e -> e.getCheckType() == EvidenceCheckType.SYNTAX_SCOPE);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.SYNTAX_SCOPE)
                .status(EvidenceCheckStatus.FAILED)
                .toolName("scope-validator")
                .exitCode(1)
                .outputExcerpt("Path traversal detected: ../etc/passwd")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertTrue(result.decision().isFailed());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Path traversal detected"));
    }

    @Test
    @DisplayName("Original vulnerability persisting after patch results in REJECTED")
    void testTargetVulnerabilityRemains_ReturnsRejected() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        // Replace rescan with target unresolved
        evidence.removeIf(e -> e.getCheckType() == EvidenceCheckType.SECURITY_RESCAN);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.SECURITY_RESCAN)
                .status(EvidenceCheckStatus.PASSED)
                .toolName("SEMGREP")
                .exitCode(0)
                .outputExcerpt("Target rule still active")
                .resultSummaryJson("{\"targetVulnerabilityResolved\":false,\"newFindingsCount\":0,\"newCriticalOrHighFindingsCount\":0}")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertTrue(result.decision().isFailed());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Original target vulnerability remains unresolved"));
    }

    @Test
    @DisplayName("New Critical/High vulnerability introduced results in REJECTED")
    void testNewCriticalFindingIntroduced_ReturnsRejected() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        // Replace rescan with new critical findings
        evidence.removeIf(e -> e.getCheckType() == EvidenceCheckType.SECURITY_RESCAN);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.SECURITY_RESCAN)
                .status(EvidenceCheckStatus.PASSED)
                .toolName("SEMGREP")
                .exitCode(0)
                .outputExcerpt("New high findings")
                .resultSummaryJson("{\"targetVulnerabilityResolved\":true,\"newFindingsCount\":2,\"newCriticalOrHighFindingsCount\":1}")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertTrue(result.decision().isFailed());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("introduces 1 new Critical/High severity security findings"));
    }

    @Test
    @DisplayName("Build compilation failure results in REJECTED")
    void testBuildFailed_ReturnsRejected() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        // Replace build with FAILED
        evidence.removeIf(e -> e.getCheckType() == EvidenceCheckType.BUILD_VERIFICATION);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.BUILD_VERIFICATION)
                .status(EvidenceCheckStatus.FAILED)
                .toolName("javac")
                .exitCode(1)
                .outputExcerpt("Compilation error: cannot find symbol")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertTrue(result.decision().isFailed());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Isolated build failed: candidate patch introduced compilation errors"));
    }

    @Test
    @DisplayName("Regression test failure results in REJECTED")
    void testRegressionTestsFailed_ReturnsRejected() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        // Replace tests with FAILED
        evidence.removeIf(e -> e.getCheckType() == EvidenceCheckType.REGRESSION_TESTS);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.REGRESSION_TESTS)
                .status(EvidenceCheckStatus.FAILED)
                .toolName("surefire")
                .exitCode(1)
                .outputExcerpt("AssertionError: expected <200> but was <500>")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertTrue(result.decision().isFailed());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Regression test suite failed"));
    }

    @Test
    @DisplayName("Phase 3: Expired evidence results in EXPIRED decision")
    void testExpiredEvidence_ReturnsExpired() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .startedAt(Instant.now().minus(java.time.Duration.ofDays(45))) // 45 days old > 30 days
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        run.setEvidenceList(evidence);
        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.EXPIRED, result.decision());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("expired"));
    }

    @Test
    @DisplayName("Phase 3: Missing evidence records results in INCOMPLETE decision")
    void testMissingEvidence_ReturnsIncomplete() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .startedAt(Instant.now())
                .evidenceList(new ArrayList<>())
                .build();

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.INCOMPLETE, result.decision());
        assertFalse(result.verified());
    }

    @Test
    @DisplayName("Phase 3: Failed root-cause verification check results in FAILED decision")
    void testRootCauseFailed_ReturnsFailed() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .startedAt(Instant.now())
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.ROOT_CAUSE_VERIFICATION)
                .status(EvidenceCheckStatus.FAILED)
                .toolName("root-cause-verifier")
                .exitCode(1)
                .outputExcerpt("Unsafe string concatenation in SQL sink detected")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.FAILED, result.decision());
        assertFalse(result.verified());
        assertTrue(result.decisionReason().contains("Root-cause verification failed"));
    }

    @Test
    @DisplayName("Regression Fix: Blocked regression tests must return BLOCKED and verified=false, never passing")
    void testRegressionTestsBlocked_ReturnsBlockedDecision() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .startedAt(Instant.now())
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        // Replace REGRESSION_TESTS with BLOCKED status (as observed in user PR failure)
        evidence.removeIf(e -> e.getCheckType() == EvidenceCheckType.REGRESSION_TESTS);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.REGRESSION_TESTS)
                .status(EvidenceCheckStatus.BLOCKED)
                .toolName("test-runner-detector")
                .exitCode(1)
                .outputExcerpt("Regression tests blocked due to build compilation failure.")
                .resultSummaryJson("{\"blocked\":true}")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.BLOCKED, result.decision());
        assertFalse(result.verified(), "Blocked regression tests must never produce verified=true");
        assertTrue(result.decisionReason().contains("blocked"));
    }

    @Test
    @DisplayName("Regression Fix: Blocked build verification must return BLOCKED and verified=false")
    void testBuildVerificationBlocked_ReturnsBlockedDecision() {
        VerificationRun run = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revision(revision)
                .baseCommitSha(baseCommitSha)
                .candidateSnapshotId(snapshotId)
                .patchHash(patchHash)
                .startedAt(Instant.now())
                .build();

        List<VerificationEvidence> evidence = createPassingEvidenceList(run);
        evidence.removeIf(e -> e.getCheckType() == EvidenceCheckType.BUILD_VERIFICATION);
        evidence.add(VerificationEvidence.builder()
                .verificationRun(run)
                .checkType(EvidenceCheckType.BUILD_VERIFICATION)
                .status(EvidenceCheckStatus.BLOCKED)
                .toolName("build-system-detector")
                .exitCode(1)
                .outputExcerpt("Build verification blocked due to syntax error.")
                .resultSummaryJson("{\"blocked\":true}")
                .build());
        run.setEvidenceList(evidence);

        String checksum = EvidenceChecksumUtil.computeChecksum(
                candidateId.toString(), baseCommitSha, snapshotId, patchHash, evidence);
        run.setEvidenceChecksum(checksum);

        RemediationPolicyEngine.PolicyEvaluationResult result = policyEngine.evaluate(revision, run);

        assertEquals(PolicyDecision.BLOCKED, result.decision());
        assertFalse(result.verified(), "Blocked build must never produce verified=true");
    }
}

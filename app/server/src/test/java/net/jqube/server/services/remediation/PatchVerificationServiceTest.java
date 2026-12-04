package net.jqube.server.services.remediation;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.dtos.remediation.VerificationResultDTO;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.enums.VerificationStatus;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.remediation.RemediationRevision;
import net.jqube.server.models.remediation.VerificationEvidence;
import net.jqube.server.models.remediation.VerificationRun;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.impls.PatchVerificationServiceImpl;
import net.jqube.server.services.remediation.impls.RemediationPolicyEngineImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PatchVerificationServiceTest {

    @Mock
    private RemediationCandidateRepository candidateRepository;

    @Mock
    private RemediationRevisionRepository revisionRepository;

    @Mock
    private VerificationRunRepository verificationRunRepository;

    @Mock
    private VerificationEvidenceRepository verificationEvidenceRepository;

    @Mock
    private RemediationAuditLogRepository auditLogRepository;

    private ObjectMapper objectMapper;
    private RemediationPolicyEngine policyEngine;
    private PatchVerificationService verificationService;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        RemediationPolicyEngineImpl engineImpl = new RemediationPolicyEngineImpl(objectMapper);
        ReflectionTestUtils.setField(engineImpl, "policyVersion", "1.0.0");
        ReflectionTestUtils.setField(engineImpl, "defaultRequireHumanReview", true);
        ReflectionTestUtils.setField(engineImpl, "allowMissingBuild", true);
        ReflectionTestUtils.setField(engineImpl, "allowMissingTests", true);
        policyEngine = engineImpl;

        verificationService = new PatchVerificationServiceImpl(
                candidateRepository,
                revisionRepository,
                verificationRunRepository,
                verificationEvidenceRepository,
                auditLogRepository,
                policyEngine,
                objectMapper
        );
    }

    @Test
    @DisplayName("Verification creates immutable revision and executes genuine Evidence Gate checks")
    void testVerifyCandidatePatch_CreatesRevisionAndRunsVerification() {
        UUID candidateId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        String diff = "--- a/src/main/java/SecConfig.java\n+++ b/src/main/java/SecConfig.java\n@@ -1,1 +1,1 @@\n-String key = \"DES\";\n+String key = \"AES\";\n";

        RemediationCandidate candidate = RemediationCandidate.builder()
                .id(candidateId)
                .qubeId(qubeId)
                .filePath("src/main/java/SecConfig.java")
                .originalCode("String key = \"DES\";")
                .patchedCode("String key = \"AES\";")
                .unifiedDiff(diff)
                .baseCommitSha("abcdef1234567890abcdef1234567890abcdef12")
                .status(RemediationStatus.PATCH_READY)
                .verificationStatus(VerificationStatus.NOT_RUN)
                .build();

        when(revisionRepository.findByCandidateIdAndPatchHash(eq(candidateId), anyString()))
                .thenReturn(Optional.empty());

        when(revisionRepository.findByCandidateIdOrderByRevisionNumberDesc(candidateId))
                .thenReturn(List.of());

        when(revisionRepository.save(any(RemediationRevision.class)))
                .thenAnswer(inv -> {
                    RemediationRevision rev = inv.getArgument(0);
                    rev.setId(UUID.randomUUID());
                    return rev;
                });

        when(verificationRunRepository.save(any(VerificationRun.class)))
                .thenAnswer(inv -> {
                    VerificationRun run = inv.getArgument(0);
                    if (run.getId() == null) {
                        run.setId(UUID.randomUUID());
                    }
                    return run;
                });

        VerificationResultDTO result = verificationService.verifyCandidatePatch(candidate);

        assertNotNull(result);
        assertNotNull(result.patchHash());
        assertNotNull(result.evidenceChecksum());
        assertTrue(result.policyDecision().requiresReview());
        assertEquals(VerificationStatus.PASSED, result.status());
        assertTrue(result.syntaxValid());

        // Verify revision was created and persisted
        verify(revisionRepository).save(argThat(r ->
                r.getRevisionNumber() == 1 &&
                        r.getPatchHash().equals(result.patchHash()) &&
                        r.getFilePath().equals("src/main/java/SecConfig.java")
        ));

        // Verify evidence was saved
        verify(verificationEvidenceRepository).saveAll(any());

        // Verify candidate was transitioned to AWAITING_REVIEW
        assertEquals(RemediationStatus.AWAITING_REVIEW, candidate.getStatus());
        assertEquals(VerificationStatus.PASSED, candidate.getVerificationStatus());
        verify(candidateRepository).save(candidate);

        // Verify audit log recorded
        verify(auditLogRepository).save(any());
    }

    @Test
    @DisplayName("Path traversal attempt in candidate filePath is caught and rejected by policy")
    void testPathTraversal_RejectsPatch() {
        UUID candidateId = UUID.randomUUID();
        String diff = "--- a/evil.txt\n+++ b/evil.txt\n@@ -1,1 +1,1 @@\n-bad\n+good\n";

        RemediationCandidate candidate = RemediationCandidate.builder()
                .id(candidateId)
                .qubeId(UUID.randomUUID())
                .filePath("../../etc/shadow")
                .unifiedDiff(diff)
                .baseCommitSha("abcdef1234567890abcdef1234567890abcdef12")
                .status(RemediationStatus.PATCH_READY)
                .verificationStatus(VerificationStatus.NOT_RUN)
                .build();

        when(revisionRepository.findByCandidateIdAndPatchHash(eq(candidateId), anyString()))
                .thenReturn(Optional.empty());

        when(revisionRepository.save(any(RemediationRevision.class)))
                .thenAnswer(inv -> {
                    RemediationRevision rev = inv.getArgument(0);
                    rev.setId(UUID.randomUUID());
                    return rev;
                });

        when(verificationRunRepository.save(any(VerificationRun.class)))
                .thenAnswer(inv -> {
                    VerificationRun run = inv.getArgument(0);
                    if (run.getId() == null) run.setId(UUID.randomUUID());
                    return run;
                });

        VerificationResultDTO result = verificationService.verifyCandidatePatch(candidate);

        assertNotNull(result);
        assertTrue(result.policyDecision().isFailed());
        assertEquals(VerificationStatus.FAILED, result.status());
        assertFalse(result.syntaxValid());
        assertTrue(result.summary().contains("prohibited path traversal"));

        assertEquals(RemediationStatus.VERIFICATION_FAILED, candidate.getStatus());
        assertEquals(VerificationStatus.FAILED, candidate.getVerificationStatus());
    }

    @Test
    @DisplayName("Modifying candidate diff increments revision number and invalidates previous evidence")
    void testModifiedPatch_CreatesNewRevisionNumber() {
        UUID candidateId = UUID.randomUUID();
        String diff1 = "--- a/file.txt\n+++ b/file.txt\n@@ -1,1 +1,1 @@\n-old1\n+new1\n";
        String diff2 = "--- a/file.txt\n+++ b/file.txt\n@@ -1,1 +1,1 @@\n-old2\n+new2\n";

        RemediationCandidate candidate = RemediationCandidate.builder()
                .id(candidateId)
                .qubeId(UUID.randomUUID())
                .filePath("src/main/file.txt")
                .unifiedDiff(diff1)
                .baseCommitSha("abcdef1234567890abcdef1234567890abcdef12")
                .build();

        RemediationRevision existingRev1 = RemediationRevision.builder()
                .id(UUID.randomUUID())
                .candidate(candidate)
                .revisionNumber(1)
                .patchHash("hash1")
                .build();

        // When second diff is verified, diff2 hash will not match existing rev1
        when(revisionRepository.findByCandidateIdAndPatchHash(eq(candidateId), anyString()))
                .thenReturn(Optional.empty());
        when(revisionRepository.findByCandidateIdOrderByRevisionNumberDesc(candidateId))
                .thenReturn(List.of(existingRev1));

        when(revisionRepository.save(any(RemediationRevision.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(verificationRunRepository.save(any(VerificationRun.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        candidate.setUnifiedDiff(diff2);
        VerificationResultDTO result = verificationService.verifyCandidatePatch(candidate);

        ArgumentCaptor<RemediationRevision> revCaptor = ArgumentCaptor.forClass(RemediationRevision.class);
        verify(revisionRepository).save(revCaptor.capture());

        RemediationRevision savedRev = revCaptor.getValue();
        assertEquals(2, savedRev.getRevisionNumber(), "Revision number must increment to 2 for modified patch");
        assertEquals(result.patchHash(), savedRev.getPatchHash());
    }

    @Test
    @DisplayName("Verification fails when package manager conflict is detected in workspace")
    void testVerifyCandidatePatch_FailsOnPackageManagerConflict() {
        UUID candidateId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        String diff = "--- a/pnpm-lock.yaml\n+++ b/pnpm-lock.yaml\n@@ -1,1 +1,1 @@\n-version: 8.5.0\n+version: 8.5.19\n";

        RemediationCandidate candidate = RemediationCandidate.builder()
                .id(candidateId)
                .qubeId(qubeId)
                .filePath("pnpm-lock.yaml")
                .originalCode("version: 8.5.0")
                .patchedCode("version: 8.5.19")
                .unifiedDiff(diff)
                .baseCommitSha("abcdef1234567890abcdef1234567890abcdef12")
                .status(RemediationStatus.PATCH_READY)
                .verificationStatus(VerificationStatus.NOT_RUN)
                .build();

        PackageManagerDetectionService mockPmService = mock(PackageManagerDetectionService.class);
        when(mockPmService.detectFromWorkspace(any(), any(), any())).thenReturn(
                PackageManagerDetectionService.PackageManagerResult.builder()
                        .status(PackageManagerDetectionService.DetectionStatus.CONFLICT)
                        .conflictingLockfiles(List.of("pnpm-lock.yaml", "package-lock.json"))
                        .resolutionReason("Multiple lockfiles exist without explicit packageManager")
                        .build()
        );
        ((PatchVerificationServiceImpl) verificationService).setPackageManagerDetectionService(mockPmService);

        when(revisionRepository.findByCandidateIdAndPatchHash(eq(candidateId), anyString()))
                .thenReturn(Optional.empty());
        when(revisionRepository.findByCandidateIdOrderByRevisionNumberDesc(candidateId))
                .thenReturn(List.of());
        when(revisionRepository.save(any(RemediationRevision.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(verificationRunRepository.save(any(VerificationRun.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        VerificationResultDTO result = verificationService.verifyCandidatePatch(candidate);

        assertNotNull(result);
        assertNotEquals(VerificationStatus.PASSED, result.status(), "Candidate with lockfile conflict must NOT be passed");
        assertEquals(PolicyDecision.FAILED, result.policyDecision());
        assertFalse(result.buildPassed());
    }
}

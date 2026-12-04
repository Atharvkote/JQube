package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.CreatePullRequestRequestDTO;
import net.jqube.server.dtos.remediation.PullRequestResponseDTO;
import net.jqube.server.enums.*;
import net.jqube.server.exceptions.qube.AccessDeniedException;
import net.jqube.server.models.auth.Role;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.github.GithubAccount;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.qube.QubeMember;
import net.jqube.server.models.remediation.*;
import net.jqube.server.repositories.*;
import net.jqube.server.security.crypto.EncryptionService;
import net.jqube.server.security.qube.QubeAuthorizationService;
import net.jqube.server.services.github.GitHubClientService;
import net.jqube.server.services.remediation.impls.RemediationDeliveryServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RemediationDeliveryServiceTest {

    @Mock
    private GitHubClientService gitHubClientService;

    @Mock
    private EncryptionService encryptionService;

    @Mock
    private QubeAuthorizationService qubeAuthorizationService;

    @Mock
    private RemediationCandidateRepository candidateRepository;

    @Mock
    private RemediationRevisionRepository revisionRepository;

    @Mock
    private VerificationRunRepository verificationRunRepository;

    @Mock
    private VerificationEvidenceRepository verificationEvidenceRepository;

    @Mock
    private RemediationDeliveryRepository deliveryRepository;

    @Mock
    private PullRequestRecordRepository pullRequestRecordRepository;

    @Mock
    private RemediationAuditLogRepository auditLogRepository;

    @Mock
    private QubeRepository qubeRepository;

    @Mock
    private QubeMemberRepository qubeMemberRepository;

    @Mock
    private GitHubAccountRepository gitHubAccountRepository;

    @Mock
    private PatchVerificationService patchVerificationService;

    @Mock
    private PackageManagerDetectionService packageManagerDetectionService;

    private RemediationDeliveryServiceImpl deliveryService;

    private User testUser;
    private Qube testQube;
    private RemediationCandidate testCandidate;
    private RemediationRevision testRevision;
    private VerificationRun testRun;
    private GithubAccount testGithubAccount;

    private final String verifiedBaseSha = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
    private final String verifiedPatchHash = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

    @BeforeEach
    void setUp() {
        deliveryService = new RemediationDeliveryServiceImpl(
                gitHubClientService,
                encryptionService,
                qubeAuthorizationService,
                candidateRepository,
                revisionRepository,
                verificationRunRepository,
                verificationEvidenceRepository,
                deliveryRepository,
                pullRequestRecordRepository,
                auditLogRepository,
                qubeRepository,
                qubeMemberRepository,
                gitHubAccountRepository,
                patchVerificationService
        );
        deliveryService.setPackageManagerDetectionService(packageManagerDetectionService);

        testUser = User.builder()
                .id(UUID.randomUUID())
                .username("security-maintainer")
                .roles(Set.of(Role.builder().name(SystemRoles.ROLE_USER).build()))
                .build();

        testQube = Qube.builder()
                .id(UUID.randomUUID())
                .name("test-qube")
                .repositoryOwner("jqube-org")
                .repositoryName("vulnerable-app")
                .defaultBranch("main")
                .build();

        testCandidate = RemediationCandidate.builder()
                .id(UUID.randomUUID())
                .qubeId(testQube.getId())
                .title("Remediate SQL Injection")
                .filePath("src/main/java/net/jqube/Repo.java")
                .patchedCode("PreparedStatement ps = conn.prepareStatement(query);")
                .patchHash(verifiedPatchHash)
                .approved(true)
                .verificationStatus(VerificationStatus.PASSED)
                .build();

        testRevision = RemediationRevision.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .revisionNumber(1)
                .baseCommitSha(verifiedBaseSha)
                .candidateSnapshotId("snapshot-001")
                .patchHash(verifiedPatchHash)
                .unifiedDiff("--- a/Repo.java\n+++ b/Repo.java\n@@ -1 +1 @@\n")
                .build();

        testRun = VerificationRun.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .revision(testRevision)
                .status(VerificationStatus.PASSED)
                .policyDecision(PolicyDecision.ACCEPTED)
                .evidenceChecksum("checksum-valid-1234567890")
                .verificationEngineVersion("1.0.0")
                .build();

        testGithubAccount = GithubAccount.builder()
                .id(UUID.randomUUID())
                .user(testUser)
                .githubId(123456L)
                .username("octocat")
                .encryptedAccessToken("encrypted_token_value")
                .build();
    }

    @Test
    @DisplayName("Should successfully deliver verified candidate: create branch, commit patch, and open PR")
    void testSuccessfulDelivery() {
        when(candidateRepository.findById(testCandidate.getId())).thenReturn(Optional.of(testCandidate));
        when(qubeRepository.findById(testQube.getId())).thenReturn(Optional.of(testQube));

        QubeMember member = QubeMember.builder().user(testUser).qube(testQube).role(QubeRoles.MAINTAINER).active(true).build();
        when(qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(testQube.getId(), testUser.getId())).thenReturn(Optional.of(member));
        doNothing().when(qubeAuthorizationService).requirePermission(member, QubeAuthorities.CREATE_PULL_REQUEST);

        when(revisionRepository.findFirstByCandidateIdOrderByRevisionNumberDesc(testCandidate.getId())).thenReturn(Optional.of(testRevision));
        when(verificationRunRepository.findFirstByCandidateIdOrderByCreatedAtDesc(testCandidate.getId())).thenReturn(Optional.of(testRun));
        when(gitHubAccountRepository.findByUser(testUser)).thenReturn(Optional.of(testGithubAccount));
        when(encryptionService.decrypt("encrypted_token_value")).thenReturn("ghp_decrypted_token");

        when(gitHubClientService.verifyRepositoryAccess("jqube-org", "vulnerable-app", "ghp_decrypted_token"))
                .thenReturn(Map.of("id", 999888L, "canPush", true));
        when(gitHubClientService.getBranchSha("jqube-org", "vulnerable-app", "main", "ghp_decrypted_token"))
                .thenReturn(verifiedBaseSha);

        when(verificationEvidenceRepository.findByVerificationRunIdOrderByStartedAtAsc(testRun.getId())).thenReturn(List.of(
                VerificationEvidence.builder()
                        .checkType(EvidenceCheckType.SYNTAX_SCOPE)
                        .status(EvidenceCheckStatus.PASSED)
                        .toolName("syntax-validator")
                        .exitCode(0)
                        .durationMs(15L)
                        .build()
        ));

        when(gitHubClientService.commitFile(any(), any(), any(), any(), any(), any(), any()))
                .thenReturn("commit_sha_new_123");
        when(gitHubClientService.createPullRequest(any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(Map.of("number", 42, "htmlUrl", "https://github.com/jqube-org/vulnerable-app/pull/42", "headSha", "commit_sha_new_123", "baseSha", verifiedBaseSha));

        when(deliveryRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(pullRequestRecordRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        CreatePullRequestRequestDTO request = new CreatePullRequestRequestDTO("custom-title", "custom-desc", null, null);
        PullRequestResponseDTO response = deliveryService.deliverRemediation(testCandidate.getId(), request, testUser);

        assertNotNull(response);
        assertEquals("42", response.pullRequestNumber());
        assertEquals("https://github.com/jqube-org/vulnerable-app/pull/42", response.pullRequestUrl());
        assertEquals("PR_CREATED", response.status());

        // Verify branch creation and commit
        verify(gitHubClientService).createBranch(eq("jqube-org"), eq("vulnerable-app"), anyString(), eq(verifiedBaseSha), eq("ghp_decrypted_token"));
        verify(gitHubClientService).commitFile(eq("jqube-org"), eq("vulnerable-app"), anyString(), eq(testCandidate.getFilePath()), eq(testCandidate.getPatchedCode()), anyString(), eq("ghp_decrypted_token"));
        verify(gitHubClientService).addLabels(eq("jqube-org"), eq("vulnerable-app"), eq(42), anyList(), eq("ghp_decrypted_token"));

        // Verify audit log persisted
        verify(auditLogRepository).save(any(RemediationAuditLog.class));
    }

    @Test
    @DisplayName("Should reject delivery when remote base commit SHA drifted after verification")
    void testBaseCommitDriftRejection() {
        when(candidateRepository.findById(testCandidate.getId())).thenReturn(Optional.of(testCandidate));
        when(qubeRepository.findById(testQube.getId())).thenReturn(Optional.of(testQube));

        QubeMember member = QubeMember.builder().user(testUser).qube(testQube).role(QubeRoles.MAINTAINER).active(true).build();
        when(qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(testQube.getId(), testUser.getId())).thenReturn(Optional.of(member));

        when(revisionRepository.findFirstByCandidateIdOrderByRevisionNumberDesc(testCandidate.getId())).thenReturn(Optional.of(testRevision));
        when(verificationRunRepository.findFirstByCandidateIdOrderByCreatedAtDesc(testCandidate.getId())).thenReturn(Optional.of(testRun));
        when(gitHubAccountRepository.findByUser(testUser)).thenReturn(Optional.of(testGithubAccount));
        when(encryptionService.decrypt("encrypted_token_value")).thenReturn("ghp_decrypted_token");

        when(gitHubClientService.verifyRepositoryAccess("jqube-org", "vulnerable-app", "ghp_decrypted_token"))
                .thenReturn(Map.of("id", 999888L, "canPush", true));

        // Remote base has advanced with new commits!
        String advancedBaseSha = "ffffffffffffffffffffffffffffffffffffffff";
        when(gitHubClientService.getBranchSha("jqube-org", "vulnerable-app", "main", "ghp_decrypted_token"))
                .thenReturn(advancedBaseSha);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                deliveryService.deliverRemediation(testCandidate.getId(), null, testUser));

        assertTrue(ex.getMessage().contains("Base commit drift detected"));

        // Remote branch must NOT be created
        verify(gitHubClientService, never()).createBranch(any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("Should reject delivery when candidate patch hash does not match verified revision")
    void testPatchHashMismatchRejection() {
        // Alter candidate patch hash post-verification
        testCandidate.setPatchHash("tampered_hash_99999999999999999999999999999999");

        when(candidateRepository.findById(testCandidate.getId())).thenReturn(Optional.of(testCandidate));
        when(qubeRepository.findById(testQube.getId())).thenReturn(Optional.of(testQube));

        QubeMember member = QubeMember.builder().user(testUser).qube(testQube).role(QubeRoles.MAINTAINER).active(true).build();
        when(qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(testQube.getId(), testUser.getId())).thenReturn(Optional.of(member));

        when(revisionRepository.findFirstByCandidateIdOrderByRevisionNumberDesc(testCandidate.getId())).thenReturn(Optional.of(testRevision));
        when(verificationRunRepository.findFirstByCandidateIdOrderByCreatedAtDesc(testCandidate.getId())).thenReturn(Optional.of(testRun));

        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                deliveryService.deliverRemediation(testCandidate.getId(), null, testUser));

        assertTrue(ex.getMessage().contains("does not match verified revision hash"));
    }

    @Test
    @DisplayName("Should reject delivery when candidate has not received human review approval")
    void testUnapprovedCandidateRejection() {
        testCandidate.setApproved(false);

        when(candidateRepository.findById(testCandidate.getId())).thenReturn(Optional.of(testCandidate));
        when(qubeRepository.findById(testQube.getId())).thenReturn(Optional.of(testQube));

        QubeMember member = QubeMember.builder().user(testUser).qube(testQube).role(QubeRoles.MAINTAINER).active(true).build();
        when(qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(testQube.getId(), testUser.getId())).thenReturn(Optional.of(member));

        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                deliveryService.deliverRemediation(testCandidate.getId(), null, testUser));

        assertTrue(ex.getMessage().contains("explicitly approved"));
    }

    @Test
    @DisplayName("Should reject delivery when user lacks CREATE_PULL_REQUEST authority on Qube")
    void testUnauthorizedUserRejection() {
        when(candidateRepository.findById(testCandidate.getId())).thenReturn(Optional.of(testCandidate));
        when(qubeRepository.findById(testQube.getId())).thenReturn(Optional.of(testQube));

        QubeMember member = QubeMember.builder().user(testUser).qube(testQube).role(QubeRoles.VIEWER).active(true).build();
        when(qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(testQube.getId(), testUser.getId())).thenReturn(Optional.of(member));

        doThrow(new AccessDeniedException("Access denied. Required permission: CREATE_PULL_REQUEST"))
                .when(qubeAuthorizationService).requirePermission(member, QubeAuthorities.CREATE_PULL_REQUEST);

        assertThrows(AccessDeniedException.class, () ->
                deliveryService.deliverRemediation(testCandidate.getId(), null, testUser));
    }

    @Test
    @DisplayName("Should reject delivery when package manager conflict is detected in workspace")
    void testDeliveryRejectionOnPackageManagerConflict() {
        testCandidate.setApproved(true);
        testCandidate.setFilePath("pnpm-lock.yaml");

        net.jqube.server.models.scans.ScanJob scanJob = new net.jqube.server.models.scans.ScanJob();
        scanJob.setId(UUID.randomUUID());
        net.jqube.server.models.scans.ScanFinding finding = new net.jqube.server.models.scans.ScanFinding();
        finding.setId(UUID.randomUUID());
        finding.setScanJob(scanJob);
        testCandidate.setFinding(finding);

        when(candidateRepository.findById(testCandidate.getId())).thenReturn(Optional.of(testCandidate));
        when(qubeRepository.findById(testQube.getId())).thenReturn(Optional.of(testQube));

        QubeMember member = QubeMember.builder().user(testUser).qube(testQube).role(QubeRoles.MAINTAINER).active(true).build();
        when(qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(testQube.getId(), testUser.getId())).thenReturn(Optional.of(member));

        when(revisionRepository.findFirstByCandidateIdOrderByRevisionNumberDesc(testCandidate.getId())).thenReturn(Optional.of(testRevision));
        when(verificationRunRepository.findFirstByCandidateIdOrderByCreatedAtDesc(testCandidate.getId())).thenReturn(Optional.of(testRun));

        when(gitHubAccountRepository.findByUser(testUser)).thenReturn(Optional.of(testGithubAccount));
        when(encryptionService.decrypt(any())).thenReturn("gho_mock_valid_token");
        when(gitHubClientService.verifyRepositoryAccess(any(), any(), any())).thenReturn(Map.of("id", 12345L));
        when(gitHubClientService.getBranchSha(any(), any(), any(), any())).thenReturn(verifiedBaseSha);

        when(packageManagerDetectionService.detectFromWorkspace(any(), any(), any()))
                .thenReturn(PackageManagerDetectionService.PackageManagerResult.builder()
                        .status(PackageManagerDetectionService.DetectionStatus.CONFLICT)
                        .conflictingLockfiles(List.of("pnpm-lock.yaml", "package-lock.json"))
                        .resolutionReason("Multiple lockfiles exist")
                        .build());

        IllegalStateException ex = assertThrows(IllegalStateException.class, () ->
                deliveryService.deliverRemediation(testCandidate.getId(), null, testUser));

        assertTrue(ex.getMessage().contains("Conflicting lockfiles detected"));
    }
}

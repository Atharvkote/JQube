package net.jqube.server.services.github;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.configs.properties.GithubWebhookProperties;
import net.jqube.server.enums.CIStatus;
import net.jqube.server.enums.DeliveryStatus;
import net.jqube.server.enums.PullRequestState;
import net.jqube.server.models.remediation.PullRequestRecord;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.remediation.RemediationDelivery;
import net.jqube.server.repositories.GitHubWebhookDeliveryRepository;
import net.jqube.server.repositories.PullRequestRecordRepository;
import net.jqube.server.repositories.RemediationAuditLogRepository;
import net.jqube.server.repositories.RemediationCandidateRepository;
import net.jqube.server.repositories.RemediationDeliveryRepository;
import net.jqube.server.services.github.impls.GitHubWebhookServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GitHubWebhookServiceTest {

    @Mock
    private GithubWebhookProperties webhookProperties;

    @Mock
    private GitHubWebhookDeliveryRepository webhookDeliveryRepository;

    @Mock
    private PullRequestRecordRepository pullRequestRecordRepository;

    @Mock
    private RemediationDeliveryRepository deliveryRepository;

    @Mock
    private RemediationCandidateRepository candidateRepository;

    @Mock
    private RemediationAuditLogRepository auditLogRepository;

    @Mock
    private net.jqube.server.services.remediation.PostMergeVerificationService postMergeVerificationService;

    private ObjectMapper objectMapper;
    private GitHubWebhookServiceImpl webhookService;

    private final String secret = "test-webhook-secret-key-32bytes-123456";

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        webhookService = new GitHubWebhookServiceImpl(
                webhookProperties,
                webhookDeliveryRepository,
                pullRequestRecordRepository,
                deliveryRepository,
                candidateRepository,
                auditLogRepository,
                postMergeVerificationService,
                objectMapper
        );
        lenient().when(webhookProperties.getSecret()).thenReturn(secret);
    }

    private String computeHmacSignature(byte[] payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        SecretKeySpec key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        mac.init(key);
        return "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload));
    }

    @Test
    @DisplayName("Should accept valid HMAC SHA-256 signature and handle replay deduplication")
    void testValidSignatureAndReplayDeduplication() throws Exception {
        byte[] payload = "{\"action\":\"ping\",\"repository\":{\"full_name\":\"jqube-org/app\"}}".getBytes(StandardCharsets.UTF_8);
        String signature = computeHmacSignature(payload);
        String deliveryId = "delivery-guid-111";

        when(webhookDeliveryRepository.existsByDeliveryGuid(deliveryId)).thenReturn(false);

        webhookService.processWebhook(deliveryId, "ping", signature, payload);

        verify(webhookDeliveryRepository).save(any());

        // Replay attempt: same deliveryId
        when(webhookDeliveryRepository.existsByDeliveryGuid(deliveryId)).thenReturn(true);
        reset(webhookDeliveryRepository);
        when(webhookDeliveryRepository.existsByDeliveryGuid(deliveryId)).thenReturn(true);

        webhookService.processWebhook(deliveryId, "ping", signature, payload);

        // Should acknowledge duplicate without saving or reprocessing
        verify(webhookDeliveryRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should reject invalid HMAC signature with SecurityException")
    void testInvalidSignatureRejected() {
        byte[] payload = "{\"action\":\"opened\"}".getBytes(StandardCharsets.UTF_8);
        String badSignature = "sha256=invalid_tampered_signature_hex_00000000000000000000000000000000";

        assertThrows(SecurityException.class, () ->
                webhookService.processWebhook("delivery-999", "pull_request", badSignature, payload));
    }

    @Test
    @DisplayName("Should detect code modification in PR synchronize event, mark stale, and invalidate verification")
    void testPrSynchronizeWithNewHeadShaMarksStale() throws Exception {
        String payloadJson = """
        {
            "action": "synchronize",
            "repository": { "full_name": "jqube-org/vulnerable-app" },
            "pull_request": {
                "number": 15,
                "head": { "sha": "new_commit_sha_22222222222222222222222222222222" }
            }
        }
        """;
        byte[] payload = payloadJson.getBytes(StandardCharsets.UTF_8);
        String signature = computeHmacSignature(payload);

        RemediationDelivery delivery = RemediationDelivery.builder()
                .id(UUID.randomUUID())
                .status(DeliveryStatus.PR_OPENED)
                .build();

        RemediationCandidate candidate = RemediationCandidate.builder()
                .id(UUID.randomUUID())
                .approved(true)
                .build();

        PullRequestRecord prRecord = PullRequestRecord.builder()
                .id(UUID.randomUUID())
                .repositoryOwner("jqube-org")
                .repositoryName("vulnerable-app")
                .pullRequestNumber(15)
                .headSha("original_verified_sha_11111111111111111111111111111111")
                .delivery(delivery)
                .candidate(candidate)
                .isStale(false)
                .ciStatus(CIStatus.PENDING)
                .build();

        when(pullRequestRecordRepository.findByRepositoryOwnerAndRepositoryNameAndPullRequestNumber("jqube-org", "vulnerable-app", 15))
                .thenReturn(Optional.of(prRecord));

        webhookService.processWebhook("delivery-sync-01", "pull_request", signature, payload);

        // Verification must be invalidated
        assertTrue(prRecord.getIsStale());
        assertEquals(CIStatus.STALE, prRecord.getCiStatus());
        assertEquals("new_commit_sha_22222222222222222222222222222222", prRecord.getHeadSha());
        assertEquals(DeliveryStatus.STALE, delivery.getStatus());
        assertFalse(candidate.getApproved());

        verify(pullRequestRecordRepository).save(prRecord);
        verify(deliveryRepository).save(delivery);
        verify(candidateRepository).save(candidate);
        verify(auditLogRepository).save(any());
    }

    @Test
    @DisplayName("Should reconcile CI status on check_suite success event")
    void testCheckSuiteConclusionReconciled() throws Exception {
        String headSha = "sha_abc_1234567890";
        String payloadJson = String.format("""
        {
            "action": "completed",
            "repository": { "full_name": "jqube-org/vulnerable-app" },
            "check_suite": {
                "head_sha": "%s",
                "status": "completed",
                "conclusion": "success"
            }
        }
        """, headSha);

        byte[] payload = payloadJson.getBytes(StandardCharsets.UTF_8);
        String signature = computeHmacSignature(payload);

        PullRequestRecord prRecord = PullRequestRecord.builder()
                .id(UUID.randomUUID())
                .pullRequestNumber(10)
                .headSha(headSha)
                .ciStatus(CIStatus.PENDING)
                .isStale(false)
                .build();

        when(pullRequestRecordRepository.findByHeadSha(headSha)).thenReturn(List.of(prRecord));

        webhookService.processWebhook("delivery-cs-01", "check_suite", signature, payload);

        assertEquals(CIStatus.SUCCESS, prRecord.getCiStatus());
        verify(pullRequestRecordRepository).save(prRecord);
    }

    @Test
    @DisplayName("Should reconcile CI status on check_run failure event")
    void testCheckRunFailureReconciled() throws Exception {
        String headSha = "sha_def_9876543210";
        String payloadJson = String.format("""
        {
            "action": "completed",
            "repository": { "full_name": "jqube-org/vulnerable-app" },
            "check_run": {
                "head_sha": "%s",
                "status": "completed",
                "conclusion": "failure",
                "name": "Integration Tests"
            }
        }
        """, headSha);

        byte[] payload = payloadJson.getBytes(StandardCharsets.UTF_8);
        String signature = computeHmacSignature(payload);

        PullRequestRecord prRecord = PullRequestRecord.builder()
                .id(UUID.randomUUID())
                .pullRequestNumber(12)
                .headSha(headSha)
                .ciStatus(CIStatus.PENDING)
                .isStale(false)
                .build();

        when(pullRequestRecordRepository.findByHeadSha(headSha)).thenReturn(List.of(prRecord));

        webhookService.processWebhook("delivery-cr-01", "check_run", signature, payload);

        assertEquals(CIStatus.FAILURE, prRecord.getCiStatus());
        assertTrue(prRecord.getCiSummary().contains("Integration Tests"));
        verify(pullRequestRecordRepository).save(prRecord);
    }

    @Test
    @DisplayName("Should process PR closed with merged=true, capture merge_commit_sha, and initiate post-merge verification")
    void testPullRequestMergedTriggersPostMergeVerification() throws Exception {
        String mergeSha = "merge_commit_sha_99999999999999999999999999999999";
        String payloadJson = String.format("""
        {
            "action": "closed",
            "number": 25,
            "repository": {
                "owner": { "login": "jqube-org" },
                "name": "vulnerable-app",
                "full_name": "jqube-org/vulnerable-app"
            },
            "pull_request": {
                "number": 25,
                "merged": true,
                "merge_commit_sha": "%s",
                "merged_by": { "login": "devops-lead" }
            }
        }
        """, mergeSha);

        byte[] payload = payloadJson.getBytes(StandardCharsets.UTF_8);
        String signature = computeHmacSignature(payload);

        RemediationCandidate candidate = RemediationCandidate.builder()
                .id(UUID.randomUUID())
                .status(net.jqube.server.enums.RemediationStatus.PR_CREATED)
                .build();

        PullRequestRecord prRecord = PullRequestRecord.builder()
                .id(UUID.randomUUID())
                .pullRequestNumber(25)
                .repositoryOwner("jqube-org")
                .repositoryName("vulnerable-app")
                .headSha("head_sha_123")
                .candidate(candidate)
                .state(PullRequestState.OPEN)
                .build();

        when(pullRequestRecordRepository.findByRepositoryOwnerAndRepositoryNameAndPullRequestNumber("jqube-org", "vulnerable-app", 25))
                .thenReturn(Optional.of(prRecord));

        webhookService.processWebhook("delivery-pr-merged-01", "pull_request", signature, payload);

        assertEquals(PullRequestState.MERGED, prRecord.getState());
        assertEquals(mergeSha, prRecord.getMergeCommitSha());
        assertEquals("devops-lead", prRecord.getMergedBy());
        assertNotNull(prRecord.getMergedAt());

        verify(postMergeVerificationService).initiatePostMergeVerification(prRecord, mergeSha, "devops-lead");
    }

    @Test
    @DisplayName("Should process PR closed without merge and transition candidate to PR_CLOSED_UNMERGED")
    void testPullRequestClosedUnmergedDoesNotResolve() throws Exception {
        String payloadJson = """
        {
            "action": "closed",
            "number": 26,
            "repository": {
                "owner": { "login": "jqube-org" },
                "name": "vulnerable-app",
                "full_name": "jqube-org/vulnerable-app"
            },
            "pull_request": {
                "number": 26,
                "merged": false
            }
        }
        """;

        byte[] payload = payloadJson.getBytes(StandardCharsets.UTF_8);
        String signature = computeHmacSignature(payload);

        RemediationCandidate candidate = RemediationCandidate.builder()
                .id(UUID.randomUUID())
                .status(net.jqube.server.enums.RemediationStatus.PR_CREATED)
                .build();

        PullRequestRecord prRecord = PullRequestRecord.builder()
                .id(UUID.randomUUID())
                .pullRequestNumber(26)
                .repositoryOwner("jqube-org")
                .repositoryName("vulnerable-app")
                .headSha("head_sha_456")
                .candidate(candidate)
                .state(PullRequestState.OPEN)
                .build();

        when(pullRequestRecordRepository.findByRepositoryOwnerAndRepositoryNameAndPullRequestNumber("jqube-org", "vulnerable-app", 26))
                .thenReturn(Optional.of(prRecord));

        webhookService.processWebhook("delivery-pr-unmerged-01", "pull_request", signature, payload);

        assertEquals(PullRequestState.CLOSED, prRecord.getState());
        assertNotNull(prRecord.getClosedAt());
        assertEquals(net.jqube.server.enums.RemediationStatus.PR_CLOSED_UNMERGED, candidate.getStatus());
        verify(postMergeVerificationService, never()).initiatePostMergeVerification(any(), any(), any());
    }
}

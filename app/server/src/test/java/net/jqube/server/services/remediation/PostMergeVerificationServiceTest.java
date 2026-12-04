package net.jqube.server.services.remediation;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.enums.*;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.remediation.*;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.impls.PostMergeVerificationServiceImpl;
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
class PostMergeVerificationServiceTest {

    @Mock
    private PostMergeVerificationJobRepository postMergeJobRepository;

    @Mock
    private RemediationRegressionRepository regressionRepository;

    @Mock
    private RemediationCandidateRepository candidateRepository;

    @Mock
    private RemediationDeliveryRepository deliveryRepository;

    @Mock
    private PullRequestRecordRepository pullRequestRecordRepository;

    @Mock
    private ScanJobRepository scanJobRepository;

    @Mock
    private ScanFindingRepository scanFindingRepository;

    @Mock
    private RemediationAuditLogRepository auditLogRepository;

    @Mock
    private OutboxEventRepository outboxEventRepository;

    @Mock
    private QubeRepository qubeRepository;

    private ObjectMapper objectMapper;
    private PostMergeVerificationServiceImpl verificationService;

    private UUID candidateId;
    private UUID qubeId;
    private Qube testQube;
    private RemediationCandidate testCandidate;
    private RemediationDelivery testDelivery;
    private PullRequestRecord testPrRecord;
    private ScanFinding targetFinding;
    private ScanJob baselineScan;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        verificationService = new PostMergeVerificationServiceImpl(
                postMergeJobRepository,
                regressionRepository,
                candidateRepository,
                deliveryRepository,
                pullRequestRecordRepository,
                scanJobRepository,
                scanFindingRepository,
                auditLogRepository,
                outboxEventRepository,
                qubeRepository,
                objectMapper
        );

        candidateId = UUID.randomUUID();
        qubeId = UUID.randomUUID();

        testQube = Qube.builder()
                .id(qubeId)
                .name("test-repo")
                .githubRepositoryId(123456L)
                .cloneUrl("https://github.com/org/test-repo.git")
                .targetBranch("main")
                .build();

        baselineScan = ScanJob.builder()
                .id(UUID.randomUUID())
                .qubeId(qubeId)
                .repositoryId(123456L)
                .commitSha("baseline_commit_sha_11111111111111111111111111111111")
                .status(ScanStatus.COMPLETED)
                .build();

        targetFinding = ScanFinding.builder()
                .id(UUID.randomUUID())
                .scanJob(baselineScan)
                .qubeId(qubeId)
                .ruleId("java.lang.security.audit.sqli")
                .filePath("src/main/java/com/app/UserDao.java")
                .fingerprint("fp-sqli-userdao-1")
                .title("SQL Injection in UserDao")
                .severity(FindingSeverity.HIGH)
                .status(FindingStatus.OPEN)
                .build();

        testCandidate = RemediationCandidate.builder()
                .id(candidateId)
                .qubeId(qubeId)
                .finding(targetFinding)
                .baseCommitSha("baseline_commit_sha_11111111111111111111111111111111")
                .status(RemediationStatus.PR_CREATED)
                .title("Fix SQL Injection")
                .build();

        testDelivery = RemediationDelivery.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .qube(testQube)
                .baseCommitSha("baseline_commit_sha_11111111111111111111111111111111")
                .branchName("jqube-fix-sqli")
                .build();

        testPrRecord = PullRequestRecord.builder()
                .id(UUID.randomUUID())
                .delivery(testDelivery)
                .candidate(testCandidate)
                .repositoryOwner("org")
                .repositoryName("test-repo")
                .pullRequestNumber(42)
                .headSha("head_sha_22222222222222222222222222222222")
                .baseSha("baseline_commit_sha_11111111111111111111111111111111")
                .state(PullRequestState.OPEN)
                .build();
    }

    @Test
    @DisplayName("Should successfully initiate post-merge verification, create ScanJob, and publish outbox event")
    void testInitiatePostMergeVerificationSuccess() {
        String mergeSha = "merge_commit_sha_33333333333333333333333333333333";
        when(qubeRepository.findById(qubeId)).thenReturn(Optional.of(testQube));
        when(postMergeJobRepository.findByCandidateIdAndMergeCommitSha(candidateId, mergeSha)).thenReturn(Optional.empty());

        UUID scanJobId = UUID.randomUUID();
        when(scanJobRepository.save(any(ScanJob.class))).thenAnswer(invocation -> {
            ScanJob job = invocation.getArgument(0);
            job.setId(scanJobId);
            return job;
        });

        when(postMergeJobRepository.save(any(PostMergeVerificationJob.class))).thenAnswer(invocation -> invocation.getArgument(0));

        PostMergeVerificationJob job = verificationService.initiatePostMergeVerification(testPrRecord, mergeSha, "octocat");

        assertNotNull(job);
        assertEquals(mergeSha, job.getMergeCommitSha());
        assertEquals(PostMergeJobStatus.SCAN_QUEUED, job.getStatus());
        assertEquals(RemediationStatus.POST_MERGE_VERIFYING, testCandidate.getStatus());
        assertEquals(mergeSha, testPrRecord.getMergeCommitSha());
        assertEquals("octocat", testPrRecord.getMergedBy());

        // Verify Outbox Event created
        ArgumentCaptor<OutboxEvent> outboxCaptor = ArgumentCaptor.forClass(OutboxEvent.class);
        verify(outboxEventRepository).save(outboxCaptor.capture());
        OutboxEvent outboxEvent = outboxCaptor.getValue();
        assertEquals("ScanJob", outboxEvent.getAggregateType());
        assertEquals(scanJobId, outboxEvent.getAggregateId());
        assertEquals("ScanRequested", outboxEvent.getEventType());
        assertTrue(outboxEvent.getPayload().contains(mergeSha));
        assertTrue(outboxEvent.getPayload().contains("POST_MERGE_VERIFICATION"));

        // Verify Audit Log saved
        verify(auditLogRepository).save(any(RemediationAuditLog.class));
    }

    @Test
    @DisplayName("Should be idempotent when post-merge verification already exists for commit")
    void testInitiatePostMergeVerificationIdempotency() {
        String mergeSha = "merge_commit_sha_33333333333333333333333333333333";
        PostMergeVerificationJob existingJob = PostMergeVerificationJob.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .mergeCommitSha(mergeSha)
                .status(PostMergeJobStatus.SCAN_RUNNING)
                .build();

        when(postMergeJobRepository.findByCandidateIdAndMergeCommitSha(candidateId, mergeSha))
                .thenReturn(Optional.of(existingJob));

        PostMergeVerificationJob result = verificationService.initiatePostMergeVerification(testPrRecord, mergeSha, "octocat");

        assertEquals(existingJob.getId(), result.getId());
        verify(scanJobRepository, never()).save(any());
        verify(outboxEventRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should mark finding and candidate RESOLVED when post-merge scan eliminates target with 0 regressions")
    void testEvaluatePostMergeScanTargetResolved() {
        UUID postMergeScanId = UUID.randomUUID();
        ScanJob postMergeScan = ScanJob.builder()
                .id(postMergeScanId)
                .qubeId(qubeId)
                .commitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(ScanStatus.COMPLETED)
                .build();

        PostMergeVerificationJob postMergeJob = PostMergeVerificationJob.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .delivery(testDelivery)
                .prRecord(testPrRecord)
                .qube(testQube)
                .baselineScan(baselineScan)
                .scanJob(postMergeScan)
                .mergeCommitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(PostMergeJobStatus.SCAN_RUNNING)
                .build();

        when(postMergeJobRepository.findByScanJobId(postMergeScanId)).thenReturn(Optional.of(postMergeJob));
        when(scanFindingRepository.findByScanJobId(baselineScan.getId())).thenReturn(List.of(targetFinding));
        // Post-merge scan has 0 findings!
        when(scanFindingRepository.findByScanJobId(postMergeScanId)).thenReturn(Collections.emptyList());

        verificationService.evaluatePostMergeScan(postMergeScan);

        assertEquals(PostMergeOutcome.RESOLVED, postMergeJob.getOutcome());
        assertEquals(PostMergeJobStatus.COMPLETED, postMergeJob.getStatus());
        assertEquals(RemediationStatus.RESOLVED, testCandidate.getStatus());
        assertEquals(FindingStatus.RESOLVED, targetFinding.getStatus());

        verify(scanFindingRepository).save(targetFinding);
        verify(postMergeJobRepository).save(postMergeJob);
        verify(candidateRepository).save(testCandidate);
        verify(regressionRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should mark candidate UNRESOLVED_AFTER_MERGE when target finding persists after merge")
    void testEvaluatePostMergeScanTargetUnresolved() {
        UUID postMergeScanId = UUID.randomUUID();
        ScanJob postMergeScan = ScanJob.builder()
                .id(postMergeScanId)
                .qubeId(qubeId)
                .commitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(ScanStatus.COMPLETED)
                .build();

        PostMergeVerificationJob postMergeJob = PostMergeVerificationJob.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .delivery(testDelivery)
                .prRecord(testPrRecord)
                .qube(testQube)
                .baselineScan(baselineScan)
                .scanJob(postMergeScan)
                .mergeCommitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(PostMergeJobStatus.SCAN_RUNNING)
                .build();

        ScanFinding stillPresentFinding = ScanFinding.builder()
                .id(UUID.randomUUID())
                .scanJob(postMergeScan)
                .qubeId(qubeId)
                .ruleId("java.lang.security.audit.sqli")
                .filePath("src/main/java/com/app/UserDao.java")
                .fingerprint("fp-sqli-userdao-1")
                .title("SQL Injection in UserDao")
                .status(FindingStatus.OPEN)
                .build();

        when(postMergeJobRepository.findByScanJobId(postMergeScanId)).thenReturn(Optional.of(postMergeJob));
        when(scanFindingRepository.findByScanJobId(baselineScan.getId())).thenReturn(List.of(targetFinding));
        when(scanFindingRepository.findByScanJobId(postMergeScanId)).thenReturn(List.of(stillPresentFinding));

        verificationService.evaluatePostMergeScan(postMergeScan);

        assertEquals(PostMergeOutcome.UNRESOLVED, postMergeJob.getOutcome());
        assertEquals(RemediationStatus.UNRESOLVED_AFTER_MERGE, testCandidate.getStatus());
        assertEquals(FindingStatus.OPEN, targetFinding.getStatus()); // Stays OPEN
        verify(regressionRepository, never()).save(any());
    }

    @Test
    @DisplayName("Should detect newly introduced regressions and mark candidate REGRESSION_DETECTED")
    void testEvaluatePostMergeScanRegressionDetected() {
        UUID postMergeScanId = UUID.randomUUID();
        ScanJob postMergeScan = ScanJob.builder()
                .id(postMergeScanId)
                .qubeId(qubeId)
                .commitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(ScanStatus.COMPLETED)
                .build();

        PostMergeVerificationJob postMergeJob = PostMergeVerificationJob.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .delivery(testDelivery)
                .prRecord(testPrRecord)
                .qube(testQube)
                .baselineScan(baselineScan)
                .scanJob(postMergeScan)
                .mergeCommitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(PostMergeJobStatus.SCAN_RUNNING)
                .build();

        // Target SQLi was eliminated, but a new XSS was introduced in the PR!
        ScanFinding newRegressionFinding = ScanFinding.builder()
                .id(UUID.randomUUID())
                .scanJob(postMergeScan)
                .qubeId(qubeId)
                .ruleId("java.lang.security.audit.xss")
                .filePath("src/main/java/com/app/UserDao.java")
                .fingerprint("fp-xss-userdao-new")
                .title("Cross-Site Scripting Introduced")
                .severity(FindingSeverity.HIGH)
                .status(FindingStatus.OPEN)
                .build();

        when(postMergeJobRepository.findByScanJobId(postMergeScanId)).thenReturn(Optional.of(postMergeJob));
        when(scanFindingRepository.findByScanJobId(baselineScan.getId())).thenReturn(List.of(targetFinding));
        when(scanFindingRepository.findByScanJobId(postMergeScanId)).thenReturn(List.of(newRegressionFinding));

        verificationService.evaluatePostMergeScan(postMergeScan);

        assertEquals(PostMergeOutcome.REGRESSION_DETECTED, postMergeJob.getOutcome());
        assertEquals(RemediationStatus.REGRESSION_DETECTED, testCandidate.getStatus());
        verify(regressionRepository).save(any(RemediationRegression.class));
    }

    @Test
    @DisplayName("Should handle scanner execution failure gracefully and mark VERIFICATION_FAILED")
    void testEvaluatePostMergeScanFailure() {
        UUID postMergeScanId = UUID.randomUUID();
        ScanJob postMergeScan = ScanJob.builder()
                .id(postMergeScanId)
                .qubeId(qubeId)
                .commitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(ScanStatus.FAILED)
                .errorMessage("Scanner container timed out")
                .build();

        PostMergeVerificationJob postMergeJob = PostMergeVerificationJob.builder()
                .id(UUID.randomUUID())
                .candidate(testCandidate)
                .delivery(testDelivery)
                .prRecord(testPrRecord)
                .qube(testQube)
                .scanJob(postMergeScan)
                .mergeCommitSha("merge_commit_sha_33333333333333333333333333333333")
                .status(PostMergeJobStatus.SCAN_RUNNING)
                .build();

        when(postMergeJobRepository.findByScanJobId(postMergeScanId)).thenReturn(Optional.of(postMergeJob));

        verificationService.evaluatePostMergeScan(postMergeScan);

        assertEquals(PostMergeJobStatus.FAILED, postMergeJob.getStatus());
        assertEquals(PostMergeOutcome.VERIFICATION_FAILED, postMergeJob.getOutcome());
        assertEquals(RemediationStatus.POST_MERGE_VERIFICATION_FAILED, testCandidate.getStatus());
    }
}

package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.SecurityMetricsDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.enums.PostMergeOutcome;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.remediation.PostMergeVerificationJob;
import net.jqube.server.models.remediation.PullRequestRecord;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.impls.RemediationMetricsServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RemediationMetricsServiceTest {

    @Mock
    private QubeRepository qubeRepository;

    @Mock
    private ScanFindingRepository scanFindingRepository;

    @Mock
    private RemediationCandidateRepository candidateRepository;

    @Mock
    private PostMergeVerificationJobRepository postMergeJobRepository;

    @Mock
    private RemediationRegressionRepository regressionRepository;

    private RemediationMetricsServiceImpl metricsService;
    private UUID qubeId;
    private Qube testQube;

    @BeforeEach
    void setUp() {
        metricsService = new RemediationMetricsServiceImpl(
                qubeRepository,
                scanFindingRepository,
                candidateRepository,
                postMergeJobRepository,
                regressionRepository
        );

        qubeId = UUID.randomUUID();
        testQube = Qube.builder().id(qubeId).name("repo-alpha").build();
    }

    @Test
    @DisplayName("Should accurately calculate security metrics and MTTR")
    void testMetricsCalculation() {
        when(qubeRepository.findById(qubeId)).thenReturn(Optional.of(testQube));
        when(scanFindingRepository.countByQubeId(qubeId)).thenReturn(10L);
        when(scanFindingRepository.countByQubeIdAndStatus(qubeId, FindingStatus.OPEN)).thenReturn(4L);
        when(scanFindingRepository.countByQubeIdAndStatus(qubeId, FindingStatus.RESOLVED)).thenReturn(6L);
        when(scanFindingRepository.countByQubeIdAndSeverity(qubeId, FindingSeverity.CRITICAL)).thenReturn(2L);
        when(scanFindingRepository.countByQubeIdAndSeverity(qubeId, FindingSeverity.HIGH)).thenReturn(3L);
        when(scanFindingRepository.countByQubeIdAndSeverity(qubeId, FindingSeverity.MEDIUM)).thenReturn(4L);
        when(scanFindingRepository.countByQubeIdAndSeverity(qubeId, FindingSeverity.LOW)).thenReturn(1L);

        when(candidateRepository.countByQubeId(qubeId)).thenReturn(8L);
        when(candidateRepository.countByQubeIdAndStatus(qubeId, RemediationStatus.RESOLVED)).thenReturn(6L);

        Instant findingCreated = Instant.now().minus(4, ChronoUnit.HOURS);
        Instant prMerged = Instant.now().minus(1, ChronoUnit.HOURS);
        Instant resolvedTime = Instant.now();

        ScanFinding finding = ScanFinding.builder()
                .id(UUID.randomUUID())
                .createdAt(findingCreated)
                .build();

        PullRequestRecord prRecord = PullRequestRecord.builder()
                .mergedAt(prMerged)
                .build();

        PostMergeVerificationJob job = PostMergeVerificationJob.builder()
                .id(UUID.randomUUID())
                .outcome(PostMergeOutcome.RESOLVED)
                .resolvedFinding(finding)
                .prRecord(prRecord)
                .updatedAt(resolvedTime)
                .build();

        when(postMergeJobRepository.findByQubeIdOrderByCreatedAtDesc(qubeId)).thenReturn(List.of(job));

        SecurityMetricsDTO metrics = metricsService.getMetrics(qubeId);

        assertNotNull(metrics);
        assertEquals(10L, metrics.totalFindings());
        assertEquals(4L, metrics.openFindings());
        assertEquals(6L, metrics.resolvedFindings());
        assertEquals(2L, metrics.criticalCount());
        assertEquals(3L, metrics.highCount());
        assertEquals(8L, metrics.totalRemediations());
        assertEquals(6L, metrics.verifiedResolutions());
        assertEquals(75.0, metrics.remediationSuccessRate()); // 6/8 = 75.0%
        assertNotNull(metrics.meanTimeToRemediateHours());
        assertTrue(metrics.meanTimeToRemediateHours() >= 3.9 && metrics.meanTimeToRemediateHours() <= 4.1);
        assertNotNull(metrics.meanTimeToVerifyHours());
        assertTrue(metrics.meanTimeToVerifyHours() >= 0.9 && metrics.meanTimeToVerifyHours() <= 1.1);
    }
}

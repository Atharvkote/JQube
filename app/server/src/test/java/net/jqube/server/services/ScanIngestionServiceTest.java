package net.jqube.server.services;

import net.jqube.server.dtos.responses.ScanIngestionResponseDTO;
import net.jqube.server.dtos.scans.ScanReportDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.ToolExecutionStatus;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.exceptions.scans.ConflictingReportException;
import net.jqube.server.exceptions.scans.InvalidReportException;
import net.jqube.server.models.qube.QubeMetrics;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.models.scans.ScanToolRun;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.PostMergeVerificationService;
import net.jqube.server.services.scan.ScanIngestionService;
import net.jqube.server.services.scan.SseLogService;
import net.jqube.server.services.scan.impls.ScanIngestionServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ScanIngestionServiceTest {

    private ScanIngestionService ingestionService;

    private ScanJobRepository scanJobRepository;
    private ScanToolRunRepository scanToolRunRepository;
    private ScanFindingRepository scanFindingRepository;
    private ScanLogRepository scanLogRepository;
    private QubeMetricsRepository qubeMetricsRepository;
    private SseLogService sseLogService;
    private PostMergeVerificationService postMergeVerificationService;

    @BeforeEach
    void setUp() {
        scanJobRepository = mock(ScanJobRepository.class);
        scanToolRunRepository = mock(ScanToolRunRepository.class);
        scanFindingRepository = mock(ScanFindingRepository.class);
        scanLogRepository = mock(ScanLogRepository.class);
        qubeMetricsRepository = mock(QubeMetricsRepository.class);
        sseLogService = mock(SseLogService.class);
        postMergeVerificationService = mock(PostMergeVerificationService.class);

        ingestionService = new ScanIngestionServiceImpl(
                scanJobRepository,
                scanToolRunRepository,
                scanFindingRepository,
                scanLogRepository,
                qubeMetricsRepository,
                sseLogService,
                postMergeVerificationService
        );
    }

    private ScanReportDTO buildValidReport(UUID scanId, UUID qubeId, Long repoId, String commitSha) {
        ScanReportDTO.ScannerExecutionDTO s1 = ScanReportDTO.ScannerExecutionDTO.builder()
                .scanner("SEMGREP")
                .status("SUCCEEDED")
                .startedAt(Instant.now().minusSeconds(10))
                .completedAt(Instant.now())
                .durationMs(1500L)
                .findingsCount(1)
                .exitCode(0)
                .build();

        ScanReportDTO.FindingDTO f1 = ScanReportDTO.FindingDTO.builder()
                .fingerprint("fp-sql-101")
                .scanner("SEMGREP")
                .ruleId("sql-injection")
                .title("SQL Injection")
                .description("Untrusted input in SQL")
                .severity("HIGH")
                .filePath("src/main/UserRepo.java")
                .lineStart(45)
                .lineEnd(48)
                .cwe("CWE-89")
                .cvssScore(8.5)
                .remediation("Use prepared statement")
                .metadataJson("{\"confidence\":\"HIGH\"}")
                .build();

        ScanReportDTO unchecksummed = ScanReportDTO.builder()
                .schemaVersion("1.0.0")
                .scanId(scanId)
                .qubeId(qubeId)
                .repositoryId(repoId)
                .commitSha(commitSha)
                .scanStartedAt(Instant.now().minusSeconds(10))
                .scanCompletedAt(Instant.now())
                .status("COMPLETED")
                .summary(new ScanReportDTO.ScanSummaryDTO(0, 1, 0, 0, 0, 1))
                .scanners(List.of(s1))
                .findings(List.of(f1))
                .build();

        String checksum = unchecksummed.computeCalculatedChecksum();

        return ScanReportDTO.builder()
                .schemaVersion("1.0.0")
                .scanId(scanId)
                .qubeId(qubeId)
                .repositoryId(repoId)
                .commitSha(commitSha)
                .scanStartedAt(unchecksummed.scanStartedAt())
                .scanCompletedAt(unchecksummed.scanCompletedAt())
                .status("COMPLETED")
                .summary(unchecksummed.summary())
                .scanners(unchecksummed.scanners())
                .findings(unchecksummed.findings())
                .checksum(checksum)
                .build();
    }

    @Test
    @DisplayName("Valid report ingestion persists findings, tool runs, updates metrics and marks scan COMPLETED")
    void testValidReportIngestion() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        Long repoId = 555L;
        String commitSha = "abcd1234efgh5678";

        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .repositoryId(repoId)
                .commitSha(commitSha)
                .status(ScanStatus.RUNNING)
                .build();

        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));
        when(scanFindingRepository.existsByScanJobIdAndFingerprint(eq(scanId), eq("fp-sql-101"))).thenReturn(false);

        QubeMetrics metrics = new QubeMetrics();
        when(qubeMetricsRepository.findByQubeId(qubeId)).thenReturn(Optional.of(metrics));

        ScanReportDTO report = buildValidReport(scanId, qubeId, repoId, commitSha);

        ScanIngestionResponseDTO response = ingestionService.ingestReport(scanId, report);

        assertTrue(response.success());
        assertEquals("INGESTED", response.status());
        assertEquals(1, response.findingsPersisted());

        // Verify scan status updated to COMPLETED only after persistence
        assertEquals(ScanStatus.COMPLETED, scanJob.getStatus());
        assertEquals(1, scanJob.getTotalFindings());
        assertEquals(1, scanJob.getHighCount());
        assertEquals(report.checksum(), scanJob.getReportChecksum());
        assertEquals("1.0.0", scanJob.getSchemaVersion());

        // Verify tool run persisted
        verify(scanToolRunRepository, times(1)).save(any(ScanToolRun.class));

        // Verify finding persisted with all metadata
        ArgumentCaptor<ScanFinding> findingCaptor = ArgumentCaptor.forClass(ScanFinding.class);
        verify(scanFindingRepository, times(1)).save(findingCaptor.capture());
        ScanFinding savedFinding = findingCaptor.getValue();
        assertEquals("SEMGREP", savedFinding.getToolName());
        assertEquals("sql-injection", savedFinding.getRuleId());
        assertEquals("CWE-89", savedFinding.getCwe());
        assertEquals(8.5, savedFinding.getCvssScore());
        assertEquals("Use prepared statement", savedFinding.getRemediation());

        // Verify metrics updated
        verify(qubeMetricsRepository, times(1)).save(metrics);
        assertEquals(1, metrics.getSuccessfulScans());

        // Verify SSE completion emitted
        verify(sseLogService, times(1)).complete(qubeId);
    }

    @Test
    @DisplayName("Non-existent scan job throws QubeNotFoundException")
    void testIngestNonExistentScan() {
        UUID scanId = UUID.randomUUID();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.empty());

        ScanReportDTO report = buildValidReport(scanId, UUID.randomUUID(), 100L, "sha");

        assertThrows(QubeNotFoundException.class, () -> ingestionService.ingestReport(scanId, report));
    }

    @Test
    @DisplayName("Mismatched repository ID throws InvalidReportException")
    void testMismatchedRepositoryId() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("sha")
                .status(ScanStatus.RUNNING)
                .build();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));

        // Report has repoId 999 instead of 100
        ScanReportDTO report = buildValidReport(scanId, qubeId, 999L, "sha");

        InvalidReportException ex = assertThrows(InvalidReportException.class, () -> ingestionService.ingestReport(scanId, report));
        assertTrue(ex.getMessage().contains("Repository ID mismatch"));
    }

    @Test
    @DisplayName("Mismatched commit SHA throws InvalidReportException")
    void testMismatchedCommitSha() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("expected-commit-sha")
                .status(ScanStatus.RUNNING)
                .build();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));

        // Report has different commit SHA
        ScanReportDTO report = buildValidReport(scanId, qubeId, 100L, "wrong-commit-sha");

        InvalidReportException ex = assertThrows(InvalidReportException.class, () -> ingestionService.ingestReport(scanId, report));
        assertTrue(ex.getMessage().contains("Commit SHA mismatch"));
    }

    @Test
    @DisplayName("Unsupported schema version throws InvalidReportException")
    void testUnsupportedSchemaVersion() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("sha")
                .status(ScanStatus.RUNNING)
                .build();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));

        ScanReportDTO report = ScanReportDTO.builder()
                .schemaVersion("2.5.0") // unsupported
                .scanId(scanId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("sha")
                .checksum("fake")
                .build();

        InvalidReportException ex = assertThrows(InvalidReportException.class, () -> ingestionService.ingestReport(scanId, report));
        assertTrue(ex.getMessage().contains("Unsupported report schema version"));
    }

    @Test
    @DisplayName("Checksum mismatch throws InvalidReportException")
    void testChecksumMismatchRejection() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("sha")
                .status(ScanStatus.RUNNING)
                .build();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));

        ScanReportDTO validReport = buildValidReport(scanId, qubeId, 100L, "sha");
        // Tampered checksum
        ScanReportDTO tamperedReport = ScanReportDTO.builder()
                .schemaVersion(validReport.schemaVersion())
                .scanId(validReport.scanId())
                .qubeId(validReport.qubeId())
                .repositoryId(validReport.repositoryId())
                .commitSha(validReport.commitSha())
                .scanStartedAt(validReport.scanStartedAt())
                .scanCompletedAt(validReport.scanCompletedAt())
                .status(validReport.status())
                .summary(validReport.summary())
                .scanners(validReport.scanners())
                .findings(validReport.findings())
                .checksum("bad-tampered-checksum-0000000000000000000000000000000000000000")
                .build();

        InvalidReportException ex = assertThrows(InvalidReportException.class, () -> ingestionService.ingestReport(scanId, tamperedReport));
        assertTrue(ex.getMessage().contains("checksum verification failed"));
    }

    @Test
    @DisplayName("Duplicate report delivery with identical checksum returns idempotent success without duplicate findings")
    void testIdempotentDuplicateDelivery() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanReportDTO report = buildValidReport(scanId, qubeId, 100L, "sha");

        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("sha")
                .status(ScanStatus.COMPLETED)
                .reportChecksum(report.checksum())
                .build();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));

        ScanIngestionResponseDTO response = ingestionService.ingestReport(scanId, report);

        assertTrue(response.success());
        assertEquals("ALREADY_INGESTED", response.status());
        assertEquals(0, response.findingsPersisted());

        // Verify finding was NOT re-saved
        verify(scanFindingRepository, never()).save(any(ScanFinding.class));
    }

    @Test
    @DisplayName("Conflicting duplicate delivery with different checksum throws ConflictingReportException")
    void testConflictingDuplicateDelivery() {
        UUID scanId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();
        ScanReportDTO report = buildValidReport(scanId, qubeId, 100L, "sha");

        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .qubeId(qubeId)
                .repositoryId(100L)
                .commitSha("sha")
                .status(ScanStatus.COMPLETED)
                .reportChecksum("original-different-checksum-1234567890abcdef1234567890abcdef")
                .build();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));

        assertThrows(ConflictingReportException.class, () -> ingestionService.ingestReport(scanId, report));
    }

    @Test
    @DisplayName("updateScanStatus transitions QUEUED scan to RUNNING")
    void testUpdateScanStatusRunning() {
        UUID scanId = UUID.randomUUID();
        ScanJob scanJob = ScanJob.builder()
                .id(scanId)
                .status(ScanStatus.QUEUED)
                .build();
        when(scanJobRepository.findById(scanId)).thenReturn(Optional.of(scanJob));

        ingestionService.updateScanStatus(scanId, ScanStatus.RUNNING);

        assertEquals(ScanStatus.RUNNING, scanJob.getStatus());
        assertNotNull(scanJob.getStartedAt());
        verify(scanJobRepository, times(1)).save(scanJob);
    }
}

package net.jqube.server.services.remediation;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.server.dtos.remediation.ScanScheduleDTO;
import net.jqube.server.dtos.remediation.ScanScheduleRequestDTO;
import net.jqube.server.dtos.responses.ScanJobResponseDTO;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.TriggerType;
import net.jqube.server.mappers.ScanMapper;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.OutboxEvent;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.models.scans.ScanSchedule;
import net.jqube.server.repositories.OutboxEventRepository;
import net.jqube.server.repositories.QubeRepository;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.repositories.ScanScheduleRepository;
import net.jqube.server.services.scan.impls.ScheduledScanServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ScheduledScanServiceTest {

    @Mock
    private QubeRepository qubeRepository;

    @Mock
    private ScanScheduleRepository scheduleRepository;

    @Mock
    private ScanJobRepository scanJobRepository;

    @Mock
    private OutboxEventRepository outboxEventRepository;

    @Mock
    private ScanMapper scanMapper;

    private ObjectMapper objectMapper;
    private ScheduledScanServiceImpl scheduledScanService;

    private UUID qubeId;
    private Qube testQube;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().findAndRegisterModules();
        scheduledScanService = new ScheduledScanServiceImpl(
                qubeRepository,
                scheduleRepository,
                scanJobRepository,
                outboxEventRepository,
                scanMapper,
                objectMapper
        );

        qubeId = UUID.randomUUID();
        testQube = Qube.builder()
                .id(qubeId)
                .name("scheduled-repo")
                .githubRepositoryId(999L)
                .cloneUrl("https://github.com/org/scheduled.git")
                .targetBranch("develop")
                .build();
        testQube.setIsDeleted(false);
    }

    @Test
    @DisplayName("Should update scan schedule settings")
    void testUpdateSchedule() {
        when(qubeRepository.findById(qubeId)).thenReturn(Optional.of(testQube));
        when(scheduleRepository.findByQubeId(qubeId)).thenReturn(Optional.empty());
        when(scheduleRepository.save(any(ScanSchedule.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ScanScheduleRequestDTO request = ScanScheduleRequestDTO.builder()
                .enabled(true)
                .cronExpression("0 0 12 * * ?")
                .targetBranch("develop")
                .build();

        ScanScheduleDTO result = scheduledScanService.updateSchedule(qubeId, request);

        assertNotNull(result);
        assertTrue(result.enabled());
        assertEquals("0 0 12 * * ?", result.cronExpression());
        assertEquals("develop", result.targetBranch());
    }

    @Test
    @DisplayName("Should skip scheduled scan execution if an active scan is already queued or running")
    void testSkipWhenActiveScanRuns() {
        ScanSchedule schedule = ScanSchedule.builder()
                .id(UUID.randomUUID())
                .qube(testQube)
                .enabled(true)
                .nextRunAt(Instant.now().minusSeconds(60))
                .targetBranch("develop")
                .build();

        when(scheduleRepository.findByEnabledTrueAndNextRunAtBefore(any(Instant.class)))
                .thenReturn(List.of(schedule));

        ScanJob activeJob = ScanJob.builder()
                .id(UUID.randomUUID())
                .qubeId(qubeId)
                .status(ScanStatus.RUNNING)
                .build();

        when(scanJobRepository.findByQubeIdAndStatusIn(eq(qubeId), anyList()))
                .thenReturn(List.of(activeJob));

        scheduledScanService.executeScheduledScans();

        // Should not enqueue new scan job
        verify(scanJobRepository, never()).save(any(ScanJob.class));
        verify(outboxEventRepository, never()).save(any(OutboxEvent.class));
        // Next run pushed back
        verify(scheduleRepository).save(schedule);
    }

    @Test
    @DisplayName("Should trigger scheduled scan now when requested manually")
    void testTriggerScanNow() {
        when(qubeRepository.findById(qubeId)).thenReturn(Optional.of(testQube));
        when(scheduleRepository.findByQubeId(qubeId)).thenReturn(Optional.empty());

        UUID jobId = UUID.randomUUID();
        when(scanJobRepository.save(any(ScanJob.class))).thenAnswer(invocation -> {
            ScanJob j = invocation.getArgument(0);
            j.setId(jobId);
            return j;
        });

        when(scheduleRepository.save(any(ScanSchedule.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ScanJobResponseDTO mockResponse = new ScanJobResponseDTO(jobId, qubeId, 999L, "HEAD", ScanStatus.QUEUED, 0, Instant.now());
        when(scanMapper.toResponseDTO(any(ScanJob.class))).thenReturn(mockResponse);

        ScanJobResponseDTO response = scheduledScanService.triggerScanNow(qubeId);

        assertNotNull(response);
        assertEquals(jobId, response.jobId());
        verify(outboxEventRepository).save(any(OutboxEvent.class));
    }
}

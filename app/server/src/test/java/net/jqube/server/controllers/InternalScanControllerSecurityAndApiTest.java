package net.jqube.server.controllers;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import net.jqube.server.configs.properties.InternalServiceProperties;
import net.jqube.server.dtos.responses.ScanIngestionResponseDTO;
import net.jqube.server.dtos.scans.ScanReportDTO;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.exceptions.scans.ConflictingReportException;
import net.jqube.server.exceptions.scans.InvalidReportException;
import net.jqube.server.filters.InternalAuthenticationFilter;
import net.jqube.server.services.scan.ScanIngestionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class InternalScanControllerSecurityAndApiTest {

    private MockMvc mockMvc;
    private ScanIngestionService scanIngestionService;
    private net.jqube.server.services.scan.ScanExecutionCoordinationService coordinationService;
    private ObjectMapper objectMapper;
    private InternalServiceProperties internalProperties;

    private static final String VALID_TOKEN = "test-internal-service-token";

    @BeforeEach
    void setUp() {
        scanIngestionService = mock(ScanIngestionService.class);
        coordinationService = mock(net.jqube.server.services.scan.ScanExecutionCoordinationService.class);
        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new JavaTimeModule());

        internalProperties = new InternalServiceProperties();
        internalProperties.setApiToken(VALID_TOKEN);

        InternalAuthenticationFilter authFilter = new InternalAuthenticationFilter(internalProperties, objectMapper);
        InternalScanController controller = new InternalScanController(scanIngestionService, coordinationService);

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .addFilter(authFilter)
                .build();
    }

    private ScanReportDTO buildReport(UUID scanId) {
        ScanReportDTO unchecksummed = ScanReportDTO.builder()
                .schemaVersion("1.0.0")
                .scanId(scanId)
                .qubeId(UUID.randomUUID())
                .repositoryId(123L)
                .commitSha("abc1234")
                .scanStartedAt(Instant.now().minusSeconds(5))
                .scanCompletedAt(Instant.now())
                .status("COMPLETED")
                .summary(new ScanReportDTO.ScanSummaryDTO(0, 0, 0, 0, 0, 0))
                .scanners(List.of())
                .findings(List.of())
                .build();

        String checksum = unchecksummed.computeCalculatedChecksum();
        return ScanReportDTO.builder()
                .schemaVersion(unchecksummed.schemaVersion())
                .scanId(unchecksummed.scanId())
                .qubeId(unchecksummed.qubeId())
                .repositoryId(unchecksummed.repositoryId())
                .commitSha(unchecksummed.commitSha())
                .scanStartedAt(unchecksummed.scanStartedAt())
                .scanCompletedAt(unchecksummed.scanCompletedAt())
                .status(unchecksummed.status())
                .summary(unchecksummed.summary())
                .scanners(unchecksummed.scanners())
                .findings(unchecksummed.findings())
                .checksum(checksum)
                .build();
    }

    @Test
    @DisplayName("Request to internal endpoint without auth token returns 401 Unauthorized")
    void testMissingAuthTokenUnauthorized() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReportDTO report = buildReport(scanId);

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/report")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(report)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.status").value(401));

        verifyNoInteractions(scanIngestionService);
    }

    @Test
    @DisplayName("Request to internal endpoint with invalid token returns 401 Unauthorized")
    void testInvalidAuthTokenUnauthorized() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReportDTO report = buildReport(scanId);

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/report")
                        .header("X-Internal-Token", "wrong-secret-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(report)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        verifyNoInteractions(scanIngestionService);
    }

    @Test
    @DisplayName("Valid token with valid report returns 201 Created and persists findings")
    void testValidReportIngestionCreated() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReportDTO report = buildReport(scanId);

        when(scanIngestionService.ingestReport(eq(scanId), any()))
                .thenReturn(ScanIngestionResponseDTO.success(scanId, 5));

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/report")
                        .header("X-Internal-Token", VALID_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(report)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("INGESTED"))
                .andExpect(jsonPath("$.data.findingsPersisted").value(5));

        verify(scanIngestionService, times(1)).ingestReport(eq(scanId), any());
    }

    @Test
    @DisplayName("Duplicate report with identical checksum returns 200 OK idempotent success")
    void testIdempotentDuplicateReturnsOk() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReportDTO report = buildReport(scanId);

        when(scanIngestionService.ingestReport(eq(scanId), any()))
                .thenReturn(ScanIngestionResponseDTO.idempotentSuccess(scanId));

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/report")
                        .header("X-Internal-Token", VALID_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(report)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("ALREADY_INGESTED"));
    }

    @Test
    @DisplayName("Conflicting duplicate report returns 409 Conflict")
    void testConflictingDuplicateReturnsConflict() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReportDTO report = buildReport(scanId);

        when(scanIngestionService.ingestReport(eq(scanId), any()))
                .thenThrow(new ConflictingReportException("Conflicting report for already completed scan"));

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/report")
                        .header("X-Internal-Token", VALID_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(report)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.data.status").value("FAILED"));
    }

    @Test
    @DisplayName("Checksum mismatch or invalid report returns 400 Bad Request")
    void testChecksumMismatchReturnsBadRequest() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReportDTO report = buildReport(scanId);

        when(scanIngestionService.ingestReport(eq(scanId), any()))
                .thenThrow(new InvalidReportException("Report checksum verification failed"));

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/report")
                        .header("X-Internal-Token", VALID_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(report)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.data.status").value("FAILED"));
    }

    @Test
    @DisplayName("Non-existent scanId returns 404 Not Found")
    void testNonExistentScanReturnsNotFound() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReportDTO report = buildReport(scanId);

        when(scanIngestionService.ingestReport(eq(scanId), any()))
                .thenThrow(new QubeNotFoundException("Scan job not found: " + scanId));

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/report")
                        .header("X-Internal-Token", VALID_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(report)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    @DisplayName("Status update with valid auth updates status and returns 200 OK")
    void testStatusUpdate() throws Exception {
        UUID scanId = UUID.randomUUID();

        mockMvc.perform(put("/api/v1/internal/scans/" + scanId + "/status")
                        .param("status", "RUNNING")
                        .header("X-Internal-Token", VALID_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(scanIngestionService, times(1)).updateScanStatus(scanId, ScanStatus.RUNNING);
    }

    @Test
    @DisplayName("Claim endpoint with valid token returns claim response")
    void testClaimEndpoint() throws Exception {
        UUID scanId = UUID.randomUUID();
        net.jqube.server.dtos.scans.ScanClaimResponseDTO claimResponse =
                new net.jqube.server.dtos.scans.ScanClaimResponseDTO(true, "CLAIMED", 1, Instant.now().plusSeconds(60), "Claim successful");

        when(coordinationService.claimJob(eq(scanId), any())).thenReturn(claimResponse);

        String requestBody = """
                {
                    "workerId": "worker-1",
                    "leaseDurationSeconds": 60
                }
                """;

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/claim")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Internal-Token", VALID_TOKEN)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.status").value("CLAIMED"))
                .andExpect(jsonPath("$.data.attempt").value(1));
    }

    @Test
    @DisplayName("Heartbeat endpoint with valid token returns renewed lease")
    void testHeartbeatEndpoint() throws Exception {
        UUID scanId = UUID.randomUUID();
        net.jqube.server.dtos.scans.ScanHeartbeatResponseDTO hbResponse =
                new net.jqube.server.dtos.scans.ScanHeartbeatResponseDTO(true, Instant.now().plusSeconds(60), "Heartbeat renewed");

        when(coordinationService.renewHeartbeat(eq(scanId), any())).thenReturn(hbResponse);

        String requestBody = """
                {
                    "workerId": "worker-1",
                    "extensionSeconds": 60
                }
                """;

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/heartbeat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Internal-Token", VALID_TOKEN)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.renewed").value(true));
    }

    @Test
    @DisplayName("Release endpoint with valid token releases lease")
    void testReleaseEndpoint() throws Exception {
        UUID scanId = UUID.randomUUID();
        net.jqube.server.dtos.scans.ScanReleaseResponseDTO releaseResponse =
                new net.jqube.server.dtos.scans.ScanReleaseResponseDTO(true, "Lease released successfully");

        when(coordinationService.releaseClaim(eq(scanId), any())).thenReturn(releaseResponse);

        String requestBody = """
                {
                    "workerId": "worker-1",
                    "reason": "Graceful shutdown"
                }
                """;

        mockMvc.perform(post("/api/v1/internal/scans/" + scanId + "/release")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-Internal-Token", VALID_TOKEN)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.released").value(true));
    }
}

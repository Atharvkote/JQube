package net.jqube.scanner.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.enums.ScanStatus;
import net.jqube.scanner.exceptions.ScannerException;
import net.jqube.scanner.models.report.ScanReport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ServerIngestionClientTest {

    private ServerIngestionClientImpl client;
    private ScannerProperties properties;
    private ObjectMapper objectMapper;
    private HttpClient mockHttpClient;
    private HttpResponse<String> mockHttpResponse;

    @BeforeEach
    void setUp() {
        properties = new ScannerProperties();
        properties.getServer().setBaseUrl("http://localhost:8080");
        properties.getServer().setApiToken("test-internal-token");
        properties.getServer().setMaxRetries(3);
        properties.getServer().setRetryBackoffMs(10); // fast for tests
        properties.getServer().setTimeoutSeconds(5);

        objectMapper = new ObjectMapper();
        objectMapper.registerModule(new com.fasterxml.jackson.datatype.jsr310.JavaTimeModule());
        mockHttpClient = mock(HttpClient.class);
        mockHttpResponse = mock(HttpResponse.class);

        client = new ServerIngestionClientImpl(properties, objectMapper);
        client.setHttpClient(mockHttpClient);
    }

    private ScanReport createTestReport(UUID scanId) {
        return ScanReport.builder()
                .schemaVersion("1.0.0")
                .scanId(scanId)
                .qubeId(UUID.randomUUID())
                .repositoryId(123L)
                .commitSha("abc1234")
                .scanStartedAt(Instant.now().minusSeconds(5))
                .scanCompletedAt(Instant.now())
                .status("COMPLETED")
                .summary(new ScanReport.ScanSummary(0, 0, 0, 0, 0, 0))
                .scanners(List.of())
                .findings(List.of())
                .checksum("sha256-mock-checksum")
                .build();
    }

    @Test
    @DisplayName("Successfully sends report with X-Internal-Token header and succeeds on 201 Created")
    void testSendReportSuccess() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReport report = createTestReport(scanId);

        when(mockHttpResponse.statusCode()).thenReturn(201);
        when(mockHttpResponse.body()).thenReturn("{\"success\":true}");
        doReturn(mockHttpResponse).when(mockHttpClient).send(any(HttpRequest.class), any());

        assertDoesNotThrow(() -> client.sendReport(report));

        ArgumentCaptor<HttpRequest> requestCaptor = ArgumentCaptor.forClass(HttpRequest.class);
        verify(mockHttpClient, times(1)).send(requestCaptor.capture(), any());

        HttpRequest sentRequest = requestCaptor.getValue();
        assertEquals("POST", sentRequest.method());
        assertTrue(sentRequest.uri().toString().contains("/api/v1/internal/scans/" + scanId + "/report"));
        assertEquals("test-internal-token", sentRequest.headers().firstValue("X-Internal-Token").orElse(null));
        assertEquals("application/json", sentRequest.headers().firstValue("Content-Type").orElse(null));
    }

    @Test
    @DisplayName("Permanent 4xx client validation errors fail immediately without retry")
    void testSendReportPermanentFailureNoRetry() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReport report = createTestReport(scanId);

        when(mockHttpResponse.statusCode()).thenReturn(400);
        when(mockHttpResponse.body()).thenReturn("{\"message\":\"Checksum mismatch\"}");
        doReturn(mockHttpResponse).when(mockHttpClient).send(any(HttpRequest.class), any());

        ScannerException ex = assertThrows(ScannerException.class, () -> client.sendReport(report));
        assertTrue(ex.getMessage().contains("400"));

        // Must NOT retry permanent 4xx error!
        verify(mockHttpClient, times(1)).send(any(HttpRequest.class), any());
    }

    @Test
    @DisplayName("Transient 5xx error is retried and succeeds on second attempt")
    void testSendReportTransientRetrySuccess() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReport report = createTestReport(scanId);

        HttpResponse<String> failResponse = mock(HttpResponse.class);
        when(failResponse.statusCode()).thenReturn(503);
        when(failResponse.body()).thenReturn("Service Unavailable");

        HttpResponse<String> successResponse = mock(HttpResponse.class);
        when(successResponse.statusCode()).thenReturn(200);
        when(successResponse.body()).thenReturn("{\"success\":true}");

        doReturn(failResponse)
                .doReturn(successResponse)
                .when(mockHttpClient).send(any(HttpRequest.class), any());

        assertDoesNotThrow(() -> client.sendReport(report));

        verify(mockHttpClient, times(2)).send(any(HttpRequest.class), any());
    }

    @Test
    @DisplayName("Exhausted retries throw ScannerException")
    void testSendReportExhaustedRetries() throws Exception {
        UUID scanId = UUID.randomUUID();
        ScanReport report = createTestReport(scanId);

        doThrow(new IOException("Connection reset by peer"))
                .when(mockHttpClient).send(any(HttpRequest.class), any());

        ScannerException ex = assertThrows(ScannerException.class, () -> client.sendReport(report));
        assertTrue(ex.getMessage().contains("Failed to deliver scan report to server after 3 attempts"));

        verify(mockHttpClient, times(3)).send(any(HttpRequest.class), any());
    }

    @Test
    @DisplayName("updateScanStatus sends PUT request with status query param and auth header")
    void testUpdateScanStatus() throws Exception {
        UUID scanId = UUID.randomUUID();

        when(mockHttpResponse.statusCode()).thenReturn(200);
        doReturn(mockHttpResponse).when(mockHttpClient).send(any(HttpRequest.class), any());

        client.updateScanStatus(scanId, ScanStatus.RUNNING);

        ArgumentCaptor<HttpRequest> requestCaptor = ArgumentCaptor.forClass(HttpRequest.class);
        verify(mockHttpClient, times(1)).send(requestCaptor.capture(), any());

        HttpRequest request = requestCaptor.getValue();
        assertEquals("PUT", request.method());
        assertTrue(request.uri().toString().contains("/api/v1/internal/scans/" + scanId + "/status?status=RUNNING"));
        assertEquals("test-internal-token", request.headers().firstValue("X-Internal-Token").orElse(null));
    }

    @Test
    @DisplayName("claimJob returns claimed=true when server returns 200 OK")
    void testClaimJobSuccess() throws Exception {
        UUID scanId = UUID.randomUUID();
        when(mockHttpResponse.statusCode()).thenReturn(200);
        when(mockHttpResponse.body()).thenReturn("""
                {
                    "success": true,
                    "data": {
                        "claimed": true,
                        "status": "CLAIMED",
                        "attempt": 1,
                        "leaseExpiresAt": "2026-11-14T20:00:00Z"
                    }
                }
                """);
        doReturn(mockHttpResponse).when(mockHttpClient).send(any(HttpRequest.class), any());

        net.jqube.scanner.models.report.ScanClaimResult result = client.claimJob(scanId, "worker-1", 60);

        assertTrue(result.claimed());
        assertEquals("CLAIMED", result.status());
        assertEquals(1, result.attempt());
    }

    @Test
    @DisplayName("claimJob returns claimed=false with conflict status when active lease held")
    void testClaimJobActiveLeaseConflict() throws Exception {
        UUID scanId = UUID.randomUUID();
        when(mockHttpResponse.statusCode()).thenReturn(409);
        when(mockHttpResponse.body()).thenReturn("""
                {
                    "success": false,
                    "data": {
                        "claimed": false,
                        "status": "ACTIVE_LEASE_HELD",
                        "message": "Active lease held by another worker"
                    }
                }
                """);
        doReturn(mockHttpResponse).when(mockHttpClient).send(any(HttpRequest.class), any());

        net.jqube.scanner.models.report.ScanClaimResult result = client.claimJob(scanId, "worker-2", 60);

        assertFalse(result.claimed());
        assertEquals("ACTIVE_LEASE_HELD", result.status());
    }

    @Test
    @DisplayName("sendHeartbeat returns true on 200 OK")
    void testSendHeartbeatSuccess() throws Exception {
        UUID scanId = UUID.randomUUID();
        when(mockHttpResponse.statusCode()).thenReturn(200);
        doReturn(mockHttpResponse).when(mockHttpClient).send(any(HttpRequest.class), any());

        boolean ok = client.sendHeartbeat(scanId, "worker-1", 60);
        assertTrue(ok);
    }

    @Test
    @DisplayName("releaseJob returns true on 200 OK")
    void testReleaseJobSuccess() throws Exception {
        UUID scanId = UUID.randomUUID();
        when(mockHttpResponse.statusCode()).thenReturn(200);
        doReturn(mockHttpResponse).when(mockHttpClient).send(any(HttpRequest.class), any());

        boolean ok = client.releaseJob(scanId, "worker-1", "Shutdown");
        assertTrue(ok);
    }
}

package net.jqube.server.controllers;

import net.jqube.server.dtos.responses.ScanDetailResponseDTO;
import net.jqube.server.dtos.responses.ScanFindingResponseDTO;
import net.jqube.server.dtos.responses.ScanSummaryResponseDTO;
import net.jqube.server.dtos.responses.ScanToolRunResponseDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.ToolExecutionStatus;
import net.jqube.server.services.scan.ScanService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ScanClientApiIntegrationTest {

    private MockMvc mockMvc;
    private ScanService scanService;

    @BeforeEach
    void setUp() {
        scanService = mock(ScanService.class);
        ScanController controller = new ScanController(scanService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    @DisplayName("GET /api/v1/qubes/scans/{jobId}/detail returns actual persisted scan state, tool runs, and findings")
    void testGetScanDetailReturnsPersistedState() throws Exception {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ScanToolRunResponseDTO toolRun = new ScanToolRunResponseDTO(
                UUID.randomUUID(), jobId, "SEMGREP", ToolExecutionStatus.SUCCEEDED,
                Instant.now().minusSeconds(10), Instant.now(), 1200L, 1, 0, null
        );

        ScanFindingResponseDTO finding = new ScanFindingResponseDTO(
                UUID.randomUUID(), jobId, qubeId, "my-repo", "SEMGREP",
                "sql-injection", "SQL Injection", "Unsanitized query input",
                FindingSeverity.HIGH, "src/main/Repo.java", 42, 45,
                "CVE-2024-1234", "org.test", "1.0.0", "1.1.0",
                "fp-sqli-42", "{\"confidence\":\"HIGH\"}", FindingStatus.OPEN,
                Instant.now(), "CWE-89", 8.8, "Use PreparedStatement"
        );

        ScanDetailResponseDTO detail = new ScanDetailResponseDTO(
                jobId, qubeId, 1234L, "abc1234",
                net.jqube.server.enums.ScanType.ALL, net.jqube.server.enums.TriggerType.MANUAL,
                ScanStatus.COMPLETED, 0, 0, 1, 0, 0, 1,
                "internal://api/v1/internal/scans/" + jobId + "/report",
                Instant.now().minusSeconds(15), Instant.now(), null, Instant.now().minusSeconds(20),
                List.of(toolRun), List.of(finding)
        );

        when(scanService.getScanJobDetail(jobId)).thenReturn(detail);

        mockMvc.perform(get("/api/v1/qubes/scans/" + jobId + "/detail")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.jobId").value(jobId.toString()))
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.totalFindings").value(1))
                .andExpect(jsonPath("$.data.toolRuns[0].toolName").value("SEMGREP"))
                .andExpect(jsonPath("$.data.toolRuns[0].status").value("SUCCEEDED"))
                .andExpect(jsonPath("$.data.findings[0].ruleId").value("sql-injection"))
                .andExpect(jsonPath("$.data.findings[0].cwe").value("CWE-89"))
                .andExpect(jsonPath("$.data.findings[0].cve").value("CVE-2024-1234"))
                .andExpect(jsonPath("$.data.findings[0].cvssScore").value(8.8))
                .andExpect(jsonPath("$.data.findings[0].remediation").value("Use PreparedStatement"));
    }

    @Test
    @DisplayName("GET /api/v1/qubes/scans/{jobId}/findings returns persisted finding records")
    void testGetScanFindingsReturnsActualRecords() throws Exception {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ScanFindingResponseDTO finding = new ScanFindingResponseDTO(
                UUID.randomUUID(), jobId, qubeId, "test-qube", "GITLEAKS",
                "secret-key", "Hardcoded Secret", "Exposed API Key",
                FindingSeverity.CRITICAL, "config/app.yml", 10, 10,
                null, null, null, null, "fp-secret", "{}", FindingStatus.OPEN,
                Instant.now(), "CWE-798", null, "Revoke secret immediately"
        );

        when(scanService.getScanFindings(jobId)).thenReturn(List.of(finding));

        mockMvc.perform(get("/api/v1/qubes/scans/" + jobId + "/findings")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].toolName").value("GITLEAKS"))
                .andExpect(jsonPath("$.data[0].severity").value("CRITICAL"))
                .andExpect(jsonPath("$.data[0].cwe").value("CWE-798"));
    }

    @Test
    @DisplayName("Failed scan returns actual error message and FAILED status")
    void testFailedScanStatusVisible() throws Exception {
        UUID jobId = UUID.randomUUID();
        UUID qubeId = UUID.randomUUID();

        ScanDetailResponseDTO detail = new ScanDetailResponseDTO(
                jobId, qubeId, 1234L, "abc1234",
                net.jqube.server.enums.ScanType.ALL, net.jqube.server.enums.TriggerType.MANUAL,
                ScanStatus.FAILED, 0, 0, 0, 0, 0, 0,
                null, Instant.now().minusSeconds(10), Instant.now(),
                "Docker container execution timed out after 300s", Instant.now().minusSeconds(15),
                List.of(), List.of()
        );

        when(scanService.getScanJobDetail(jobId)).thenReturn(detail);

        mockMvc.perform(get("/api/v1/qubes/scans/" + jobId + "/detail")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("FAILED"))
                .andExpect(jsonPath("$.data.errorMessage").value("Docker container execution timed out after 300s"))
                .andExpect(jsonPath("$.data.totalFindings").value(0));
    }
}

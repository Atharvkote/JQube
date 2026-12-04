package net.jqube.server.controllers;

import net.jqube.server.responses.Response;
import net.jqube.server.responses.dataDTOs.HealthResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class HealthAPICheckTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    @InjectMocks
    private HealthAPICheck healthAPICheck;

    @Test
    void testHealthCheck_HealthyDatabase() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class))).thenReturn(1);

        ResponseEntity<Response<HealthResponse>> response = healthAPICheck.healthCheck();

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertTrue(response.getBody().isSuccess());

        HealthResponse health = response.getBody().getData();
        assertEquals("UP", health.getStatus());
        assertEquals("UP", health.getDatabaseStatus());
        assertNotNull(health.getDatabaseLatencyMs());
        assertNotNull(health.getComponents());
        assertTrue(health.getComponents().containsKey("database"));
        assertTrue(health.getComponents().containsKey("threads"));
        assertTrue(health.getComponents().containsKey("memory"));
    }

    @Test
    void testHealthCheck_DatabaseFailure_Degraded() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class)))
                .thenThrow(new RuntimeException("Connection refused"));

        ResponseEntity<Response<HealthResponse>> response = healthAPICheck.healthCheck();

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        HealthResponse health = response.getBody().getData();
        assertEquals("DEGRADED", health.getStatus());
        assertEquals("DOWN", health.getDatabaseStatus());
    }

    @Test
    void testLivenessProbe() {
        ResponseEntity<Map<String, Object>> response = healthAPICheck.livenessProbe();
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("UP", response.getBody().get("status"));
        assertNotNull(response.getBody().get("timestamp"));
    }

    @Test
    void testReadinessProbe_Success() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class))).thenReturn(1);

        ResponseEntity<Map<String, Object>> response = healthAPICheck.readinessProbe();
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("UP", response.getBody().get("status"));
        assertEquals("UP", response.getBody().get("database"));
    }

    @Test
    void testReadinessProbe_DatabaseDown_Returns503() {
        when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class)))
                .thenThrow(new RuntimeException("DB offline"));

        ResponseEntity<Map<String, Object>> response = healthAPICheck.readinessProbe();
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("DOWN", response.getBody().get("status"));
        assertEquals("DOWN", response.getBody().get("database"));
        assertTrue(response.getBody().containsKey("databaseError"));
    }

    @Test
    void testSystemMetrics() {
        ResponseEntity<Response<Map<String, Object>>> response = healthAPICheck.systemMetrics();
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertTrue(response.getBody().isSuccess());

        Map<String, Object> data = response.getBody().getData();
        assertTrue(data.containsKey("uptimeMs"));
        assertTrue(data.containsKey("availableProcessors"));
        assertTrue(data.containsKey("freeMemoryBytes"));
        assertTrue(data.containsKey("threadCount"));
    }
}

package net.jqube.server.controllers;

import lombok.extern.slf4j.Slf4j;
import net.jqube.server.responses.Response;
import net.jqube.server.responses.dataDTOs.HealthResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.lang.management.ManagementFactory;
import java.lang.management.ThreadMXBean;
import java.util.HashMap;
import java.util.Map;

@Slf4j
@RestController
public class HealthAPICheck {

    @Autowired(required = false)
    private JdbcTemplate jdbcTemplate;

    @GetMapping({"/health", "/api/v1/health"})
    public ResponseEntity<Response<HealthResponse>> healthCheck() {
        Runtime runtime = Runtime.getRuntime();
        Map<String, Object> components = new HashMap<>();

        String dbStatus = "UNKNOWN";
        Long dbLatencyMs = null;

        if (jdbcTemplate != null) {
            long start = System.currentTimeMillis();
            try {
                Integer result = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
                dbLatencyMs = System.currentTimeMillis() - start;
                dbStatus = (result != null && result == 1) ? "UP" : "DEGRADED";
            } catch (Exception e) {
                dbLatencyMs = System.currentTimeMillis() - start;
                dbStatus = "DOWN";
                log.warn("Health check: Database connectivity test failed: {}", e.getMessage());
            }
        }

        Map<String, Object> dbDetails = new HashMap<>();
        dbDetails.put("status", dbStatus);
        if (dbLatencyMs != null) {
            dbDetails.put("latencyMs", dbLatencyMs);
        }
        components.put("database", dbDetails);

        ThreadMXBean threadMXBean = ManagementFactory.getThreadMXBean();
        Map<String, Object> threadDetails = new HashMap<>();
        threadDetails.put("threadCount", threadMXBean.getThreadCount());
        threadDetails.put("peakThreadCount", threadMXBean.getPeakThreadCount());
        components.put("threads", threadDetails);

        long usedMemory = runtime.totalMemory() - runtime.freeMemory();
        Map<String, Object> memoryDetails = new HashMap<>();
        memoryDetails.put("usedBytes", usedMemory);
        memoryDetails.put("freeBytes", runtime.freeMemory());
        memoryDetails.put("totalBytes", runtime.totalMemory());
        memoryDetails.put("maxBytes", runtime.maxMemory());
        double memoryUsagePct = ((double) usedMemory / runtime.maxMemory()) * 100.0;
        memoryDetails.put("usagePercent", Math.round(memoryUsagePct * 100.0) / 100.0);
        components.put("memory", memoryDetails);

        String overallStatus = "DOWN".equals(dbStatus) ? "DEGRADED" : "UP";

        HealthResponse health = HealthResponse.builder()
                .status(overallStatus)
                .availableProcessors(runtime.availableProcessors())
                .freeMemory(runtime.freeMemory())
                .totalMemory(runtime.totalMemory())
                .maxMemory(runtime.maxMemory())
                .javaVersion(System.getProperty("java.version"))
                .osName(System.getProperty("os.name"))
                .uptime(ManagementFactory.getRuntimeMXBean().getUptime())
                .databaseStatus(dbStatus)
                .databaseLatencyMs(dbLatencyMs)
                .components(components)
                .build();

        return ResponseEntity.ok(
                Response.<HealthResponse>builder()
                        .message("Server is " + overallStatus)
                        .data(health)
                        .success(true)
                        .build()
        );
    }

    @GetMapping({"/health/live", "/api/v1/health/live"})
    public ResponseEntity<Map<String, Object>> livenessProbe() {
        Map<String, Object> body = new HashMap<>();
        body.put("status", "UP");
        body.put("timestamp", System.currentTimeMillis());
        return ResponseEntity.ok(body);
    }

    @GetMapping({"/health/ready", "/api/v1/health/ready"})
    public ResponseEntity<Map<String, Object>> readinessProbe() {
        Map<String, Object> body = new HashMap<>();
        boolean ready = true;

        if (jdbcTemplate != null) {
            try {
                Integer result = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
                if (result == null || result != 1) {
                    ready = false;
                }
            } catch (Exception e) {
                ready = false;
                body.put("databaseError", e.getMessage());
            }
        }

        body.put("status", ready ? "UP" : "DOWN");
        body.put("database", ready ? "UP" : "DOWN");

        if (ready) {
            return ResponseEntity.ok(body);
        } else {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(body);
        }
    }

    @GetMapping("/api/v1/metrics/system")
    public ResponseEntity<Response<Map<String, Object>>> systemMetrics() {
        Runtime runtime = Runtime.getRuntime();
        ThreadMXBean threadMXBean = ManagementFactory.getThreadMXBean();

        Map<String, Object> metrics = new HashMap<>();
        metrics.put("uptimeMs", ManagementFactory.getRuntimeMXBean().getUptime());
        metrics.put("availableProcessors", runtime.availableProcessors());
        metrics.put("freeMemoryBytes", runtime.freeMemory());
        metrics.put("totalMemoryBytes", runtime.totalMemory());
        metrics.put("maxMemoryBytes", runtime.maxMemory());
        metrics.put("threadCount", threadMXBean.getThreadCount());
        metrics.put("peakThreadCount", threadMXBean.getPeakThreadCount());
        metrics.put("totalStartedThreadCount", threadMXBean.getTotalStartedThreadCount());

        return ResponseEntity.ok(
                Response.<Map<String, Object>>builder()
                        .message("System metrics retrieved successfully")
                        .data(metrics)
                        .success(true)
                        .build()
        );
    }
}

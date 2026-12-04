package net.jqube.scanner.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.enums.ScanStatus;
import net.jqube.scanner.exceptions.ScannerException;
import net.jqube.scanner.models.report.ScanClaimResult;
import net.jqube.scanner.models.report.ScanReport;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ServerIngestionClientImpl implements ServerIngestionClient {

    private final ScannerProperties properties;
    private final ObjectMapper objectMapper;

    private HttpClient httpClient;

    private synchronized HttpClient getHttpClient() {
        if (httpClient == null) {
            int timeoutSeconds = properties.getServer().getTimeoutSeconds();
            httpClient = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(timeoutSeconds))
                    .build();
        }
        return httpClient;
    }

    // Exposed for testing
    public void setHttpClient(HttpClient client) {
        this.httpClient = client;
    }

    @Override
    public void updateScanStatus(UUID scanId, ScanStatus status) {
        if (scanId == null || status == null) return;

        String baseUrl = properties.getServer().getBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/api/v1/internal/scans/" + scanId + "/status?status=" + status;
        String apiToken = properties.getServer().getApiToken();

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("X-Internal-Token", apiToken)
                    .timeout(Duration.ofSeconds(properties.getServer().getTimeoutSeconds()))
                    .PUT(HttpRequest.BodyPublishers.noBody())
                    .build();

            HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                log.info("Successfully updated scan status to {} for scanId={}", status, scanId);
            } else {
                log.warn("Server responded with non-2xx status {} when updating scan status for scanId={}: {}",
                        response.statusCode(), scanId, response.body());
            }
        } catch (Exception e) {
            log.warn("Failed to notify server of scan status update for scanId={}: {}", scanId, e.getMessage());
        }
    }

    @Override
    public ScanClaimResult claimJob(UUID scanId, String workerId, int leaseDurationSeconds) {
        if (scanId == null || workerId == null) {
            return ScanClaimResult.of(false, "INVALID_REQUEST", null, null, "scanId and workerId must not be null");
        }

        String baseUrl = properties.getServer().getBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/api/v1/internal/scans/" + scanId + "/claim";
        String apiToken = properties.getServer().getApiToken();

        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "workerId", workerId,
                    "leaseDurationSeconds", leaseDurationSeconds
            ));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .header("X-Internal-Token", apiToken)
                    .timeout(Duration.ofSeconds(properties.getServer().getTimeoutSeconds()))
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            int statusCode = response.statusCode();

            if (statusCode == 200) {
                JsonNode root = objectMapper.readTree(response.body());
                JsonNode data = root.has("data") ? root.get("data") : root;
                int attempt = data.has("attempt") && !data.get("attempt").isNull() ? data.get("attempt").asInt() : 1;
                Instant leaseExpiresAt = data.has("leaseExpiresAt") && !data.get("leaseExpiresAt").isNull()
                        ? Instant.parse(data.get("leaseExpiresAt").asText()) : Instant.now().plusSeconds(leaseDurationSeconds);
                return ScanClaimResult.of(true, "CLAIMED", attempt, leaseExpiresAt, "Claim successful");
            }

            if (statusCode == 409) {
                // Conflict: already completed, active lease held, or max attempts exhausted
                try {
                    JsonNode root = objectMapper.readTree(response.body());
                    JsonNode data = root.has("data") ? root.get("data") : root;
                    String status = data.has("status") ? data.get("status").asText() : "CONFLICT";
                    String msg = data.has("message") ? data.get("message").asText() : response.body();
                    return ScanClaimResult.of(false, status, null, null, msg);
                } catch (Exception parseEx) {
                    return ScanClaimResult.of(false, "CONFLICT", null, null, response.body());
                }
            }

            if (statusCode >= 400 && statusCode < 500) {
                return ScanClaimResult.of(false, "CLIENT_ERROR", null, null, "HTTP " + statusCode + ": " + response.body());
            }

            // 5xx Server Error
            return ScanClaimResult.of(false, "TRANSIENT_SERVER_ERROR", null, null, "Server error " + statusCode);

        } catch (IOException e) {
            log.warn("Network error claiming job scanId={} for workerId={}: {}", scanId, workerId, e.getMessage());
            return ScanClaimResult.of(false, "TRANSIENT_SERVER_ERROR", null, null, e.getMessage());
        } catch (Exception e) {
            log.error("Unexpected error claiming job scanId={}: {}", scanId, e.getMessage(), e);
            return ScanClaimResult.of(false, "TRANSIENT_SERVER_ERROR", null, null, e.getMessage());
        }
    }

    @Override
    public boolean sendHeartbeat(UUID scanId, String workerId, int extensionSeconds) {
        if (scanId == null || workerId == null) return false;

        String baseUrl = properties.getServer().getBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/api/v1/internal/scans/" + scanId + "/heartbeat";
        String apiToken = properties.getServer().getApiToken();

        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "workerId", workerId,
                    "extensionSeconds", extensionSeconds
            ));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .header("X-Internal-Token", apiToken)
                    .timeout(Duration.ofSeconds(properties.getServer().getTimeoutSeconds()))
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            return response.statusCode() == 200;
        } catch (Exception e) {
            log.warn("Failed to send heartbeat for scanId={}, workerId={}: {}", scanId, workerId, e.getMessage());
            return false;
        }
    }

    @Override
    public boolean releaseJob(UUID scanId, String workerId, String reason) {
        if (scanId == null || workerId == null) return false;

        String baseUrl = properties.getServer().getBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/api/v1/internal/scans/" + scanId + "/release";
        String apiToken = properties.getServer().getApiToken();

        try {
            String payload = objectMapper.writeValueAsString(Map.of(
                    "workerId", workerId,
                    "reason", reason != null ? reason : "Normal release"
            ));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("Content-Type", "application/json")
                    .header("X-Internal-Token", apiToken)
                    .timeout(Duration.ofSeconds(properties.getServer().getTimeoutSeconds()))
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            return response.statusCode() == 200;
        } catch (Exception e) {
            log.warn("Failed to release lease for scanId={}, workerId={}: {}", scanId, workerId, e.getMessage());
            return false;
        }
    }

    @Override
    public void sendReport(ScanReport report) {
        if (report == null || report.scanId() == null) {
            throw new ScannerException("Report or scanId must not be null");
        }

        String baseUrl = properties.getServer().getBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/api/v1/internal/scans/" + report.scanId() + "/report";
        String apiToken = properties.getServer().getApiToken();

        String jsonPayload;
        try {
            jsonPayload = objectMapper.writeValueAsString(report);
        } catch (Exception e) {
            throw new ScannerException("Failed to serialize scan report for scanId=" + report.scanId() + ": " + e.getMessage(), e);
        }

        int maxRetries = properties.getServer().getMaxRetries();
        long backoffMs = properties.getServer().getRetryBackoffMs();

        for (int attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                log.info("Sending scan report to server (attempt {}/{}): scanId={}, sizeBytes={}",
                        attempt, maxRetries, report.scanId(), jsonPayload.getBytes().length);

                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(url))
                        .header("Content-Type", "application/json")
                        .header("X-Internal-Token", apiToken)
                        .timeout(Duration.ofSeconds(properties.getServer().getTimeoutSeconds()))
                        .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                        .build();

                HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
                int statusCode = response.statusCode();

                if (statusCode >= 200 && statusCode < 300) {
                    log.info("Report ingestion acknowledged by server for scanId={}: statusCode={}", report.scanId(), statusCode);
                    return; // Success!
                }

                if (statusCode >= 400 && statusCode < 500) {
                    // Permanent validation / client error — DO NOT retry
                    log.error("Server permanently rejected report for scanId={}: statusCode={}, response={}",
                            report.scanId(), statusCode, response.body());
                    throw new ScannerException("Server rejected report with client error (" + statusCode + "): " + response.body());
                }

                // 5xx Server Error — eligible for retry
                log.warn("Server returned transient error {} on attempt {}/{} for scanId={}: {}",
                        statusCode, attempt, maxRetries, report.scanId(), response.body());

            } catch (IOException e) {
                log.warn("Network error connecting to server on attempt {}/{} for scanId={}: {}",
                        attempt, maxRetries, report.scanId(), e.getMessage());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new ScannerException("Report transmission interrupted for scanId=" + report.scanId(), e);
            }

            if (attempt < maxRetries) {
                long sleepTime = backoffMs * (1L << (attempt - 1));
                try {
                    log.info("Waiting {}ms before retry attempt {} for scanId={}", sleepTime, attempt + 1, report.scanId());
                    Thread.sleep(sleepTime);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new ScannerException("Retry backoff interrupted for scanId=" + report.scanId(), e);
                }
            }
        }

        throw new ScannerException("Failed to deliver scan report to server after " + maxRetries + " attempts for scanId=" + report.scanId());
    }

    @Override
    public void sendVerificationReport(net.jqube.scanner.models.verification.VerificationReport report) {
        if (report == null || report.candidateId() == null) {
            throw new ScannerException("Verification report or candidateId must not be null");
        }

        String baseUrl = properties.getServer().getBaseUrl().replaceAll("/+$", "");
        String url = baseUrl + "/api/v1/internal/remediations/" + report.candidateId() + "/verification-report";
        String apiToken = properties.getServer().getApiToken();

        String jsonPayload;
        try {
            jsonPayload = objectMapper.writeValueAsString(report);
        } catch (Exception e) {
            throw new ScannerException("Failed to serialize verification report for candidateId=" + report.candidateId() + ": " + e.getMessage(), e);
        }

        int maxRetries = properties.getServer().getMaxRetries();
        long backoffMs = properties.getServer().getRetryBackoffMs();

        for (int attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                log.info("Sending verification report to server (attempt {}/{}): candidateId={}, revisionId={}",
                        attempt, maxRetries, report.candidateId(), report.revisionId());

                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(url))
                        .header("Content-Type", "application/json")
                        .header("X-Internal-Token", apiToken)
                        .timeout(Duration.ofSeconds(properties.getServer().getTimeoutSeconds()))
                        .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                        .build();

                HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
                int statusCode = response.statusCode();

                if (statusCode >= 200 && statusCode < 300) {
                    log.info("Verification report acknowledged by server for candidateId={}: statusCode={}", report.candidateId(), statusCode);
                    return;
                }

                if (statusCode >= 400 && statusCode < 500) {
                    log.error("Server permanently rejected verification report for candidateId={}: statusCode={}, response={}",
                            report.candidateId(), statusCode, response.body());
                    throw new ScannerException("Server rejected verification report with client error (" + statusCode + "): " + response.body());
                }

                log.warn("Server returned transient error {} on attempt {}/{} for candidateId={}: {}",
                        statusCode, attempt, maxRetries, report.candidateId(), response.body());

            } catch (IOException e) {
                log.warn("Network error sending verification report on attempt {}/{} for candidateId={}: {}",
                        attempt, maxRetries, report.candidateId(), e.getMessage());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new ScannerException("Verification report transmission interrupted for candidateId=" + report.candidateId(), e);
            }

            if (attempt < maxRetries) {
                long sleepTime = backoffMs * (1L << (attempt - 1));
                try {
                    Thread.sleep(sleepTime);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new ScannerException("Retry backoff interrupted for candidateId=" + report.candidateId(), e);
                }
            }
        }

        throw new ScannerException("Failed to deliver verification report to server after " + maxRetries + " attempts for candidateId=" + report.candidateId());
    }
}

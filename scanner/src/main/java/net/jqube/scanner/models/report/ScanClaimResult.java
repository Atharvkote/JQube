package net.jqube.scanner.models.report;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.Instant;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ScanClaimResult(
        boolean claimed,
        String status,
        Integer attempt,
        Instant leaseExpiresAt,
        String message
) {
    public static ScanClaimResult of(boolean claimed, String status, Integer attempt, Instant leaseExpiresAt, String message) {
        return new ScanClaimResult(claimed, status, attempt, leaseExpiresAt, message);
    }
}

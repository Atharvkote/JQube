package net.jqube.server.dtos.responses;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScanIngestionResponseDTO(
        boolean success,
        String status,
        UUID scanId,
        int findingsPersisted,
        String message
) {
    public static ScanIngestionResponseDTO success(UUID scanId, int count) {
        return new ScanIngestionResponseDTO(true, "INGESTED", scanId, count, "Scan findings successfully persisted");
    }

    public static ScanIngestionResponseDTO idempotentSuccess(UUID scanId) {
        return new ScanIngestionResponseDTO(true, "ALREADY_INGESTED", scanId, 0, "Scan report already ingested with matching checksum");
    }

    public static ScanIngestionResponseDTO failure(UUID scanId, String message) {
        return new ScanIngestionResponseDTO(false, "FAILED", scanId, 0, message);
    }
}

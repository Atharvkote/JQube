package net.jqube.scanner.models.messages;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.Instant;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ScanCompletedMessage(
        UUID eventId,
        UUID jobId,
        UUID qubeId,
        Long repositoryId,
        String commitSha,
        String status,
        int critical,
        int high,
        int medium,
        int low,
        String resultLocation,
        Instant completedAt,
        String errorMessage
) {
}

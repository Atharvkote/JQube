package net.jqube.scanner.models.messages;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import net.jqube.scanner.enums.ScanType;
import net.jqube.scanner.enums.TriggerType;

import java.time.Instant;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ScanRequestedMessage(
        UUID eventId,
        UUID jobId,
        UUID qubeId,
        Long repositoryId,
        String repositoryUrl,
        String branch,
        String commitSha,
        ScanType scanType,
        TriggerType triggerType,
        Instant requestedAt
) {
}

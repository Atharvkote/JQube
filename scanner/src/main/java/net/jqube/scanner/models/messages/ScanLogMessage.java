package net.jqube.scanner.models.messages;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.Instant;
import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ScanLogMessage(
        UUID qubeId,
        UUID jobId,
        String source,
        String level,
        String eventType,
        String log,
        Instant timestamp
) {
    public ScanLogMessage(UUID qubeId, UUID jobId, String source, String level, String eventType, String log) {
        this(qubeId, jobId, source, level, eventType, log, Instant.now());
    }

    public ScanLogMessage(UUID qubeId, String log) {
        this(qubeId, null, "SCANNER", "INFO", "LOG", log, Instant.now());
    }
}

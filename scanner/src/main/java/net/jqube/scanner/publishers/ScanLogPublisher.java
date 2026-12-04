package net.jqube.scanner.publishers;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.models.messages.ScanLogMessage;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;
import java.util.regex.Pattern;

@Slf4j
@Component
@RequiredArgsConstructor
public class ScanLogPublisher {

    private final RabbitTemplate rabbitTemplate;
    private final ScannerProperties properties;

    // Pattern to sanitize obvious secrets (API keys, tokens, passwords)
    private static final Pattern TOKEN_PATTERN = Pattern.compile(
            "(?i)(password|token|secret|api[_-]?key|bearer)\\s*[:=]\\s*['\"]?([^'\"\\s]+)['\"]?"
    );

    public void publishLog(UUID qubeId, UUID jobId, String source, String level, String eventType, String logMessage) {
        if (qubeId == null) {
            return;
        }

        String sanitized = sanitize(logMessage);
        ScanLogMessage message = new ScanLogMessage(
                qubeId,
                jobId,
                source != null ? source : "SCANNER",
                level != null ? level : "INFO",
                eventType != null ? eventType : "LOG",
                sanitized,
                Instant.now()
        );

        try {
            rabbitTemplate.convertAndSend(
                    properties.getRabbitmq().getScanResultExchange(),
                    properties.getRabbitmq().getScanLogRoutingKey(),
                    message
            );
        } catch (Exception e) {
            log.error("Failed to publish scan log event for qubeId={}: {}", qubeId, e.getMessage());
        }
    }

    public void publishInfo(UUID qubeId, UUID jobId, String source, String eventType, String message) {
        log.info("[{}:{}] {}", source, eventType, message);
        publishLog(qubeId, jobId, source, "INFO", eventType, message);
    }

    public void publishWarn(UUID qubeId, UUID jobId, String source, String eventType, String message) {
        log.warn("[{}:{}] {}", source, eventType, message);
        publishLog(qubeId, jobId, source, "WARN", eventType, message);
    }

    public void publishError(UUID qubeId, UUID jobId, String source, String eventType, String message) {
        log.error("[{}:{}] {}", source, eventType, message);
        publishLog(qubeId, jobId, source, "ERROR", eventType, message);
    }

    public void publishToolOutput(UUID qubeId, UUID jobId, String toolName, String line, boolean isError) {
        if (line == null || line.isBlank()) {
            return;
        }
        String lower = line.toLowerCase();
        String level = "INFO";
        if (lower.contains("error") || lower.contains("fatal")) {
            level = "ERROR";
        } else if (lower.contains("warn")) {
            level = "WARN";
        }
        log.info("[{}:OUTPUT] {}", toolName, line);
        publishLog(qubeId, jobId, toolName.toUpperCase(), level, "TOOL_OUTPUT", line);
    }

    private String sanitize(String input) {
        if (input == null) {
            return "";
        }
        return TOKEN_PATTERN.matcher(input).replaceAll("$1=***REDACTED***");
    }
}

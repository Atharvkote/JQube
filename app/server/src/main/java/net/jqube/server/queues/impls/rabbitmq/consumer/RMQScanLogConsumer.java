package net.jqube.server.queues.impls.rabbitmq.consumer;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.models.scans.ScanLog;
import net.jqube.server.queues.message.ScanLogMessage;
import net.jqube.server.repositories.ScanLogRepository;
import net.jqube.server.services.scan.SseLogService;
import org.springframework.amqp.rabbit.annotation.Exchange;
import org.springframework.amqp.rabbit.annotation.Queue;
import org.springframework.amqp.rabbit.annotation.QueueBinding;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import java.time.Instant;

@Slf4j
@Component
@RequiredArgsConstructor
public class RMQScanLogConsumer {

    private final SseLogService sseLogService;
    private final ScanLogRepository scanLogRepository;

    @RabbitListener(bindings = @QueueBinding(
            value = @Queue(value = "jqube.scan.logs.queue", durable = "true"),
            exchange = @Exchange(value = "jqube.scan.result", type = "topic", durable = "true"),
            key = "scan.log"
    ), ackMode = "AUTO")
    public void consumeLog(ScanLogMessage message) {
        if (message == null || message.qubeId() == null) {
            return;
        }

        String sanitizedLog = sanitizeLog(message.log());

        // 1. Emit live log via SSE
        sseLogService.emitLog(message.qubeId(), sanitizedLog);

        // 2. Persist log to database
        try {
            ScanLog scanLog = ScanLog.builder()
                    .qubeId(message.qubeId())
                    .scanJobId(message.jobId())
                    .source(message.source() != null ? message.source() : "SCANNER")
                    .logLevel(message.level() != null ? message.level() : "INFO")
                    .eventType(message.eventType() != null ? message.eventType() : "LOG")
                    .message(sanitizedLog)
                    .timestamp(message.timestamp() != null ? message.timestamp() : Instant.now())
                    .build();

            scanLogRepository.save(scanLog);
        } catch (Exception e) {
            log.error("Failed to persist scan log for qubeId={}: {}", message.qubeId(), e.getMessage());
        }
    }

    private String sanitizeLog(String raw) {
        if (raw == null) {
            return "";
        }
        return org.springframework.web.util.HtmlUtils.htmlEscape(raw);
    }
}

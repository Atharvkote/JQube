package net.jqube.scanner.publishers;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.models.messages.ScanCompletedMessage;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class ScanResultPublisher {

    private final RabbitTemplate rabbitTemplate;
    private final ScannerProperties properties;

    public void publishScanCompleted(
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
            String errorMessage
    ) {
        ScanCompletedMessage message = new ScanCompletedMessage(
                UUID.randomUUID(),
                jobId,
                qubeId,
                repositoryId,
                commitSha,
                status,
                critical,
                high,
                medium,
                low,
                resultLocation,
                Instant.now(),
                errorMessage
        );

        log.info("Publishing scan completion: jobId={}, status={}, critical={}, high={}, medium={}, low={}, resultLocation={}",
                jobId, status, critical, high, medium, low, resultLocation);

        rabbitTemplate.convertAndSend(
                properties.getRabbitmq().getScanResultExchange(),
                properties.getRabbitmq().getScanCompletedRoutingKey(),
                message
        );
    }
}

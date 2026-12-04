package net.jqube.scanner.consumers;

import com.rabbitmq.client.Channel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.models.messages.ScanRequestedMessage;
import net.jqube.scanner.models.report.ScanClaimResult;
import net.jqube.scanner.services.ScanOrchestrator;
import net.jqube.scanner.services.ScannerWorkerIdentity;
import net.jqube.scanner.services.ServerIngestionClient;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Slf4j
@Component
@RequiredArgsConstructor
public class ScanJobConsumer {

    private final ScanOrchestrator scanOrchestrator;
    private final ServerIngestionClient serverIngestionClient;
    private final ScannerWorkerIdentity workerIdentity;

    @RabbitListener(
            queues = "${jqube.rabbitmq.scan-job-queue:jqube.scan.jobs}",
            containerFactory = "rabbitListenerContainerFactory"
    )
    public void consumeScanJob(
            ScanRequestedMessage message,
            Channel channel,
            @Header(AmqpHeaders.DELIVERY_TAG) long deliveryTag
    ) throws IOException {

        log.info("Received scan job message: deliveryTag={}, jobId={}",
                deliveryTag, message != null ? message.jobId() : null);

        // 1. Validate payload structure
        if (message == null || message.jobId() == null) {
            log.warn("Rejecting invalid or malformed scan job message without requeue: deliveryTag={}", deliveryTag);
            channel.basicReject(deliveryTag, false); // Route to DLQ, prevent poison pill loop
            return;
        }

        // 2. Distributed claim against authoritative server state
        ScanClaimResult claimResult = serverIngestionClient.claimJob(
                message.jobId(),
                workerIdentity.getWorkerId(),
                60 // 60 seconds lease duration
        );

        // 3. Evaluate claim result
        if ("ALREADY_COMPLETED".equalsIgnoreCase(claimResult.status())) {
            log.info("Scan jobId={} already COMPLETED. Acknowledging duplicate message without execution: deliveryTag={}",
                    message.jobId(), deliveryTag);
            channel.basicAck(deliveryTag, false);
            return;
        }

        if ("ACTIVE_LEASE_HELD".equalsIgnoreCase(claimResult.status())) {
            log.info("Scan jobId={} is actively leased by another worker. Acknowledging duplicate delivery: deliveryTag={}",
                    message.jobId(), deliveryTag);
            channel.basicAck(deliveryTag, false);
            return;
        }

        if ("MAX_ATTEMPTS_EXHAUSTED".equalsIgnoreCase(claimResult.status())) {
            log.error("Scan jobId={} has exhausted maximum retry attempts. Rejecting to DLQ: deliveryTag={}",
                    message.jobId(), deliveryTag);
            channel.basicReject(deliveryTag, false);
            return;
        }

        if ("TRANSIENT_SERVER_ERROR".equalsIgnoreCase(claimResult.status())) {
            log.warn("Server temporarily unreachable when claiming scan jobId={}. NACK with requeue: deliveryTag={}",
                    message.jobId(), deliveryTag);
            channel.basicNack(deliveryTag, false, true);
            return;
        }

        if (!claimResult.claimed()) {
            log.error("Permanent claim failure for scan jobId={}, status={}. Rejecting without requeue: deliveryTag={}",
                    message.jobId(), claimResult.status(), deliveryTag);
            channel.basicReject(deliveryTag, false);
            return;
        }

        // 4. Claim granted! Acknowledge message since job is safely tracked in PostgreSQL
        channel.basicAck(deliveryTag, false);
        log.info("Scan jobId={} successfully claimed by workerId={}, attempt={}. Message acknowledged deliveryTag={}",
                message.jobId(), workerIdentity.getWorkerId(), claimResult.attempt(), deliveryTag);

        // 5. Execute scan orchestration
        try {
            scanOrchestrator.orchestrate(message, claimResult.attempt());
        } catch (Exception e) {
            log.error("Error during scan orchestration for claimed jobId={}: {}", message.jobId(), e.getMessage(), e);
        }
    }
}

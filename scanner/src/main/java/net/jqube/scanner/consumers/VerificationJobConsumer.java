package net.jqube.scanner.consumers;

import com.rabbitmq.client.Channel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.models.messages.VerificationJobMessage;
import net.jqube.scanner.services.IndependentVerificationService;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.support.AmqpHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Slf4j
@Component
@RequiredArgsConstructor
public class VerificationJobConsumer {

    private final IndependentVerificationService independentVerificationService;

    @RabbitListener(
            queues = "${jqube.rabbitmq.verification-job-queue:jqube.verification.jobs}",
            containerFactory = "rabbitListenerContainerFactory"
    )
    public void consumeVerificationJob(
            VerificationJobMessage message,
            Channel channel,
            @Header(AmqpHeaders.DELIVERY_TAG) long deliveryTag
    ) throws IOException {

        log.info("Received verification job message: deliveryTag={}, candidateId={}, revisionId={}",
                deliveryTag,
                message != null ? message.candidateId() : null,
                message != null ? message.revisionId() : null);

        // 1. Validate payload structure
        if (message == null || message.candidateId() == null || message.baseCommitSha() == null) {
            log.warn("Rejecting invalid or malformed verification job message: deliveryTag={}", deliveryTag);
            channel.basicReject(deliveryTag, false); // Route to DLQ, prevent poison pill loop
            return;
        }

        // 2. Execute isolated multi-step verification pipeline
        try {
            independentVerificationService.executeVerification(
                    message.candidateId(),
                    message.revisionId(),
                    message.qubeId(),
                    message.jobId(),
                    message.repoUrl(),
                    message.baseCommitSha(),
                    message.candidateSnapshotId(),
                    message.filePath(),
                    message.unifiedDiff(),
                    message.expectedPatchHash(),
                    message.targetRuleId(),
                    message.files()
            );

            // 3. Acknowledge message from broker ONLY after execution and report delivery succeed
            channel.basicAck(deliveryTag, false);
            log.info("Verification job completed and acknowledged: candidateId={}, revisionId={}, deliveryTag={}",
                    message.candidateId(), message.revisionId(), deliveryTag);

        } catch (Exception e) {
            log.error("Unhandled exception during independent verification execution for candidateId={}: {}. Requeueing job.",
                    message.candidateId(), e.getMessage(), e);
            // Requeue message for retry on transient failures
            channel.basicNack(deliveryTag, false, true);
        }
    }
}

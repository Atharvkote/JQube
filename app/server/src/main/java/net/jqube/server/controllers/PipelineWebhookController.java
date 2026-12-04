package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.responses.Response;
import net.jqube.server.services.pipeline.WebhookManagementService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/webhooks/pipelines")
@RequiredArgsConstructor
@Tag(name = "Pipeline Webhooks", description = "Public HMAC SHA-256 authenticated webhook listener for pipeline event triggers")
public class PipelineWebhookController {

    private final WebhookManagementService webhookManagementService;

    @Operation(summary = "Receive authenticated repository event for a specific pipeline")
    @PostMapping("/{pipelineId}")
    public ResponseEntity<Response<Void>> receivePipelineWebhook(
            @PathVariable UUID pipelineId,
            @RequestHeader(value = "X-GitHub-Delivery", required = false) String deliveryGuid,
            @RequestHeader(value = "X-GitHub-Event", required = false, defaultValue = "push") String eventType,
            @RequestHeader(value = "X-Hub-Signature-256", required = false) String signatureHeader,
            @RequestBody byte[] rawPayload
    ) {
        log.info("Received pipeline webhook delivery for pipeline id '{}', event '{}' (delivery: {})",
                pipelineId, eventType, deliveryGuid);

        if ("ping".equalsIgnoreCase(eventType)) {
            return ResponseEntity.ok(Response.<Void>builder()
                    .success(true)
                    .status(HttpStatus.OK.value())
                    .message("Pong! Pipeline webhook connectivity verified.")
                    .build());
        }

        webhookManagementService.processIncomingWebhook(pipelineId, deliveryGuid, eventType, signatureHeader, rawPayload);

        return ResponseEntity.ok(Response.<Void>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .message("Webhook processed and pipeline execution dispatched.")
                .build());
    }
}

package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.github.GitHubWebhookDeliveryDTO;
import net.jqube.server.responses.Response;
import net.jqube.server.services.github.GitHubWebhookService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/webhooks/github")
@RequiredArgsConstructor
@Tag(name = "GitHub Webhooks", description = "HMAC SHA-256 authenticated webhook receiver for GitHub CI/CD, PRs, and Check Runs")
public class GitHubWebhookController {

    private final GitHubWebhookService gitHubWebhookService;

    @Operation(summary = "Receive authenticated GitHub webhook notification")
    @PostMapping
    public ResponseEntity<Response<Void>> receiveWebhook(
            @RequestHeader(value = "X-GitHub-Delivery", required = false) String deliveryGuid,
            @RequestHeader(value = "X-GitHub-Event", required = false, defaultValue = "ping") String eventType,
            @RequestHeader(value = "X-Hub-Signature-256", required = false) String signatureHeader,
            @RequestBody byte[] rawPayload
    ) {
        log.info("Received GitHub webhook event '{}' (delivery: {})", eventType, deliveryGuid);

        if ("ping".equalsIgnoreCase(eventType)) {
            return ResponseEntity.ok(Response.<Void>builder()
                    .success(true)
                    .status(HttpStatus.OK.value())
                    .message("Pong! GitHub webhook connectivity verified.")
                    .build());
        }

        gitHubWebhookService.processWebhook(deliveryGuid, eventType, signatureHeader, rawPayload);

        return ResponseEntity.ok(Response.<Void>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .message("Webhook processed and CI state reconciled successfully.")
                .build());
    }

    @Operation(summary = "Get paged list of webhook deliveries for observatory")
    @GetMapping("/deliveries")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<Page<GitHubWebhookDeliveryDTO>>> getDeliveries(
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) String repositoryFullName,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)));
        Page<GitHubWebhookDeliveryDTO> deliveries = gitHubWebhookService.getDeliveries(eventType, repositoryFullName, pageable);
        return ResponseEntity.ok(Response.<Page<GitHubWebhookDeliveryDTO>>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(deliveries)
                .message("Retrieved webhook deliveries successfully.")
                .build());
    }

    @Operation(summary = "Get detailed webhook delivery by ID")
    @GetMapping("/deliveries/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<GitHubWebhookDeliveryDTO>> getDelivery(@PathVariable UUID id) {
        GitHubWebhookDeliveryDTO delivery = gitHubWebhookService.getDelivery(id);
        return ResponseEntity.ok(Response.<GitHubWebhookDeliveryDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(delivery)
                .message("Retrieved webhook delivery details.")
                .build());
    }

    @Operation(summary = "Retry delivery execution for a recorded webhook")
    @PostMapping("/deliveries/{id}/retry")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<GitHubWebhookDeliveryDTO>> retryDelivery(@PathVariable UUID id) {
        GitHubWebhookDeliveryDTO retried = gitHubWebhookService.retryDelivery(id);
        return ResponseEntity.ok(Response.<GitHubWebhookDeliveryDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(retried)
                .message("Webhook delivery retried successfully.")
                .build());
    }
}

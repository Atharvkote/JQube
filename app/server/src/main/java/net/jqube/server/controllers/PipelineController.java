package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.pipeline.*;
import net.jqube.server.responses.Response;
import net.jqube.server.services.pipeline.PipelineExecutionService;
import net.jqube.server.services.pipeline.QubePipelineService;
import net.jqube.server.services.pipeline.WebhookManagementService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/pipelines")
@RequiredArgsConstructor
@Tag(name = "Qube CI/CD Pipelines", description = "Enterprise pipeline configuration, stages, secrets, executions, and Evidence Gate triggers")
public class PipelineController {

    private final QubePipelineService pipelineService;
    private final PipelineExecutionService executionService;
    private final WebhookManagementService webhookManagementService;

    @Operation(summary = "Create a new Qube CI/CD pipeline")
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<QubePipelineDTO>> createPipeline(
            @Valid @RequestBody CreatePipelineRequest request,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        String username = userDetails != null ? userDetails.getUsername() : "user";
        QubePipelineDTO created = pipelineService.createPipeline(request, username);
        return ResponseEntity.status(HttpStatus.CREATED).body(Response.<QubePipelineDTO>builder()
                .success(true)
                .status(HttpStatus.CREATED.value())
                .data(created)
                .message("Pipeline created successfully.")
                .build());
    }

    @Operation(summary = "Update an existing pipeline configuration")
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<QubePipelineDTO>> updatePipeline(
            @PathVariable UUID id,
            @Valid @RequestBody CreatePipelineRequest request,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        String username = userDetails != null ? userDetails.getUsername() : "user";
        QubePipelineDTO updated = pipelineService.updatePipeline(id, request, username);
        return ResponseEntity.ok(Response.<QubePipelineDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(updated)
                .message("Pipeline updated successfully.")
                .build());
    }

    @Operation(summary = "Get pipeline configuration by ID")
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<QubePipelineDTO>> getPipeline(@PathVariable UUID id) {
        QubePipelineDTO pipeline = pipelineService.getPipeline(id);
        return ResponseEntity.ok(Response.<QubePipelineDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(pipeline)
                .message("Pipeline retrieved.")
                .build());
    }

    @Operation(summary = "Get pipelines for a Qube repository or all pipelines")
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<Page<QubePipelineDTO>>> getPipelinesByQube(
            @RequestParam(required = false) UUID qubeId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)));
        Page<QubePipelineDTO> pipelines = qubeId != null
                ? pipelineService.getPipelinesByQube(qubeId, pageable)
                : pipelineService.getAllPipelines(pageable);
        return ResponseEntity.ok(Response.<Page<QubePipelineDTO>>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(pipelines)
                .message("Pipelines retrieved.")
                .build());
    }

    @Operation(summary = "Delete pipeline")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<Void>> deletePipeline(@PathVariable UUID id) {
        pipelineService.deletePipeline(id);
        return ResponseEntity.ok(Response.<Void>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .message("Pipeline deleted successfully.")
                .build());
    }

    @Operation(summary = "Trigger a pipeline execution manually")
    @PostMapping("/{id}/trigger")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<PipelineExecutionDTO>> triggerPipeline(
            @PathVariable UUID id,
            @RequestBody(required = false) TriggerPipelineRequest request,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        String username = userDetails != null ? userDetails.getUsername() : "manual-trigger";
        PipelineExecutionDTO execution = executionService.triggerExecution(id, request, username);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(Response.<PipelineExecutionDTO>builder()
                .success(true)
                .status(HttpStatus.ACCEPTED.value())
                .data(execution)
                .message("Pipeline execution triggered and queued.")
                .build());
    }

    @Operation(summary = "Get execution history for a pipeline")
    @GetMapping("/{id}/executions")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<Page<PipelineExecutionDTO>>> getExecutions(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)));
        Page<PipelineExecutionDTO> executions = executionService.getExecutionsByPipeline(id, pageable);
        return ResponseEntity.ok(Response.<Page<PipelineExecutionDTO>>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(executions)
                .message("Executions retrieved.")
                .build());
    }

    @Operation(summary = "Get execution details including stages and logs")
    @GetMapping("/executions/{executionId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<PipelineExecutionDTO>> getExecution(@PathVariable UUID executionId) {
        PipelineExecutionDTO execution = executionService.getExecution(executionId);
        return ResponseEntity.ok(Response.<PipelineExecutionDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(execution)
                .message("Execution retrieved.")
                .build());
    }

    @Operation(summary = "Cancel an in-progress pipeline execution")
    @PostMapping("/executions/{executionId}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<PipelineExecutionDTO>> cancelExecution(
            @PathVariable UUID executionId,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        String username = userDetails != null ? userDetails.getUsername() : "user";
        PipelineExecutionDTO cancelled = executionService.cancelExecution(executionId, username);
        return ResponseEntity.ok(Response.<PipelineExecutionDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(cancelled)
                .message("Pipeline execution cancelled.")
                .build());
    }

    @Operation(summary = "Delete a pipeline execution run and its security findings")
    @DeleteMapping({"/executions/{executionId}", "/{pipelineId}/executions/{executionId}"})
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<Void>> deleteExecution(
            @PathVariable UUID executionId
    ) {
        executionService.deleteExecution(executionId);
        return ResponseEntity.ok(Response.<Void>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .message("Pipeline execution run and associated findings deleted successfully.")
                .build());
    }

    @Operation(summary = "Register webhook for automated pipeline triggering")
    @PostMapping("/{id}/webhook")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<WebhookRegistrationDTO>> registerWebhook(
            @PathVariable UUID id,
            @RequestParam(required = false) String callbackBaseUrl,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        String username = userDetails != null ? userDetails.getUsername() : "user";
        WebhookRegistrationDTO reg = webhookManagementService.registerWebhook(id, callbackBaseUrl, username);
        return ResponseEntity.ok(Response.<WebhookRegistrationDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(reg)
                .message("Webhook registered successfully.")
                .build());
    }

    @Operation(summary = "Get webhook status for pipeline")
    @GetMapping("/{id}/webhook")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<WebhookRegistrationDTO>> getWebhookStatus(@PathVariable UUID id) {
        WebhookRegistrationDTO status = webhookManagementService.getWebhookStatus(id);
        return ResponseEntity.ok(Response.<WebhookRegistrationDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(status)
                .message("Webhook status retrieved.")
                .build());
    }

    @Operation(summary = "Unregister or disable webhook for pipeline")
    @DeleteMapping("/{id}/webhook")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<Void>> unregisterWebhook(@PathVariable UUID id) {
        webhookManagementService.unregisterWebhook(id);
        return ResponseEntity.ok(Response.<Void>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .message("Webhook unregistered.")
                .build());
    }
}

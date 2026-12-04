package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import net.jqube.server.dtos.remediation.*;
import net.jqube.server.dtos.responses.ScanJobResponseDTO;
import net.jqube.server.responses.Response;
import net.jqube.server.services.remediation.PostMergeVerificationService;
import net.jqube.server.services.remediation.RemediationMetricsService;
import net.jqube.server.services.remediation.RemediationService;
import net.jqube.server.services.scan.ScheduledScanService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/remediations")
@RequiredArgsConstructor
@Tag(name = "AI Remediation", description = "AI Vulnerability Remediation, Patch Generation, and Git PR Automation operations")
@SecurityRequirement(name = "bearerAuth")
public class RemediationController {

    private final RemediationService remediationService;
    private final PostMergeVerificationService postMergeVerificationService;
    private final RemediationMetricsService remediationMetricsService;
    private final ScheduledScanService scheduledScanService;
    private final net.jqube.server.services.remediation.providers.GeminiAIProvider geminiAIProvider;

    @Operation(summary = "Get AI provider quota, models health and active engine status")
    @GetMapping("/ai-quota")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<Map<String, Object>>> getAIQuota() {
        Map<String, Object> quota = geminiAIProvider.getAIQuotaStatus();
        return ResponseEntity.ok(
                Response.<Map<String, Object>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(quota)
                        .message("AI provider quota and health status fetched successfully")
                        .build()
        );
    }

    @Operation(summary = "Generate candidate code patch for a finding")
    @PostMapping("/generate")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCandidateDTO>> generatePatch(
            @Valid @RequestBody GeneratePatchRequestDTO request) {
        String username = getAuthenticatedUsername();
        RemediationCandidateDTO candidate = remediationService.generatePatch(request, username);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                Response.<RemediationCandidateDTO>builder()
                        .success(true)
                        .status(HttpStatus.CREATED.value())
                        .data(candidate)
                        .message("Candidate remediation patch generated successfully!")
                        .build()
        );
    }

    @Operation(summary = "Create multi-finding remediation campaign")
    @PostMapping("/campaigns")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<List<RemediationCandidateDTO>>> createCampaign(
            @Valid @RequestBody CreateCampaignRequestDTO request) {
        String username = getAuthenticatedUsername();
        List<RemediationCandidateDTO> candidates = remediationService.createCampaign(request, username);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                Response.<List<RemediationCandidateDTO>>builder()
                        .success(true)
                        .status(HttpStatus.CREATED.value())
                        .data(candidates)
                        .message("Remediation campaign launched with " + candidates.size() + " candidate patches!")
                        .build()
        );
    }

    @Operation(summary = "Update candidate code patch (creates updated revision)")
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCandidateDTO>> updateCandidateCode(
            @PathVariable UUID id,
            @RequestBody UpdateCandidateCodeRequestDTO request) {
        String username = getAuthenticatedUsername();
        RemediationCandidateDTO candidate = remediationService.updateCandidateCode(id, request, username);
        return ResponseEntity.ok(
                Response.<RemediationCandidateDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidate)
                        .message("Candidate patch code updated successfully. Verify to finalize revision.")
                        .build()
        );
    }

    @Operation(summary = "Get candidate patch by ID")
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<RemediationCandidateDTO>> getCandidate(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        RemediationCandidateDTO candidate = remediationService.getCandidate(id, username);
        return ResponseEntity.ok(
                Response.<RemediationCandidateDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidate)
                        .message("Candidate patch retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get code diff details for candidate patch")
    @GetMapping("/{id}/diff")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<Map<String, String>>> getCandidateDiff(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        Map<String, String> diff = remediationService.getCandidateDiff(id, username);
        return ResponseEntity.ok(
                Response.<Map<String, String>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(diff)
                        .message("Candidate patch diff retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Trigger Evidence Gate verification pipeline for candidate patch")
    @PostMapping("/{id}/verify")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<VerificationResultDTO>> verifyCandidate(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        VerificationResultDTO result = remediationService.verifyCandidate(id, username);
        return ResponseEntity.ok(
                Response.<VerificationResultDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Evidence Gate verification executed successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get latest verification run with granular evidence records")
    @GetMapping("/{id}/verification")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<VerificationRunDTO>> getLatestVerification(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        VerificationRunDTO run = remediationService.getLatestVerification(id, username);
        return ResponseEntity.ok(
                Response.<VerificationRunDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(run)
                        .message(run != null ? "Verification details retrieved successfully!" : "No verification run found for candidate.")
                        .build()
        );
    }

    @Operation(summary = "Get all immutable revisions for candidate patch")
    @GetMapping("/{id}/revisions")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationRevisionDTO>>> getCandidateRevisions(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        List<RemediationRevisionDTO> revisions = remediationService.getRevisions(id, username);
        return ResponseEntity.ok(
                Response.<List<RemediationRevisionDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(revisions)
                        .message("Remediation revisions retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Submit human review decision (APPROVED or REJECTED) for candidate patch")
    @PostMapping("/{id}/review")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCandidateDTO>> reviewCandidate(
            @PathVariable UUID id,
            @Valid @RequestBody ReviewDecisionRequestDTO request) {
        String username = getAuthenticatedUsername();
        RemediationCandidateDTO candidate = remediationService.reviewCandidate(id, request, username);
        return ResponseEntity.ok(
                Response.<RemediationCandidateDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidate)
                        .message("Remediation review decision recorded successfully!")
                        .build()
        );
    }

    @Operation(summary = "Approve candidate patch after review")
    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCandidateDTO>> approveCandidate(
            @PathVariable UUID id,
            @RequestBody(required = false) ApprovePatchRequestDTO request) {
        String username = getAuthenticatedUsername();
        RemediationCandidateDTO candidate = remediationService.approveCandidate(id, request, username);
        return ResponseEntity.ok(
                Response.<RemediationCandidateDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidate)
                        .message("Remediation patch approved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Reject candidate patch")
    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCandidateDTO>> rejectCandidate(
            @PathVariable UUID id,
            @Valid @RequestBody RejectPatchRequestDTO request) {
        String username = getAuthenticatedUsername();
        RemediationCandidateDTO candidate = remediationService.rejectCandidate(id, request, username);
        return ResponseEntity.ok(
                Response.<RemediationCandidateDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidate)
                        .message("Remediation patch rejected successfully!")
                        .build()
        );
    }

    @Operation(summary = "Create remediation branch and Pull Request on GitHub")
    @PostMapping("/{id}/pull-request")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<PullRequestResponseDTO>> createPullRequest(
            @PathVariable UUID id,
            @RequestBody(required = false) CreatePullRequestRequestDTO request) {
        String username = getAuthenticatedUsername();
        PullRequestResponseDTO pr = remediationService.createPullRequest(id, request, username);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                Response.<PullRequestResponseDTO>builder()
                        .success(true)
                        .status(HttpStatus.CREATED.value())
                        .data(pr)
                        .message("Remediation branch created and Pull Request opened successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get delivery record for candidate")
    @GetMapping("/{id}/delivery")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<RemediationDeliveryDTO>> getDelivery(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        RemediationDeliveryDTO delivery = remediationService.getDelivery(id, username);
        return ResponseEntity.ok(
                Response.<RemediationDeliveryDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(delivery)
                        .message(delivery != null ? "Delivery details retrieved successfully!" : "No delivery record found.")
                        .build()
        );
    }

    @Operation(summary = "Get Pull Request record with real-time CI status")
    @GetMapping("/{id}/pr-record")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<PullRequestRecordDTO>> getPullRequestRecord(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        PullRequestRecordDTO pr = remediationService.getPullRequestRecord(id, username);
        return ResponseEntity.ok(
                Response.<PullRequestRecordDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(pr)
                        .message(pr != null ? "Pull request record retrieved successfully!" : "No pull request record found.")
                        .build()
        );
    }

    @Operation(summary = "Get complete remediation audit trail")
    @GetMapping("/{id}/audit-trail")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationAuditLogDTO>>> getAuditTrail(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        List<RemediationAuditLogDTO> auditTrail = remediationService.getAuditLogs(id, username);
        return ResponseEntity.ok(
                Response.<List<RemediationAuditLogDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(auditTrail)
                        .message("Audit trail retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Close active remediation workflow")
    @PostMapping("/{id}/close")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<Void>> closeRemediation(
            @PathVariable UUID id,
            @RequestBody(required = false) Map<String, String> body) {
        String username = getAuthenticatedUsername();
        String reason = body != null && body.containsKey("reason") ? body.get("reason") : "Closed by user";
        remediationService.closeRemediation(id, reason, username);
        return ResponseEntity.ok(
                Response.<Void>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .message("Remediation workflow closed successfully.")
                        .build()
        );
    }

    @Operation(summary = "Get candidate patch by finding ID")
    @GetMapping("/by-finding/{findingId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<RemediationCandidateDTO>> getCandidateByFinding(@PathVariable UUID findingId) {
        String username = getAuthenticatedUsername();
        RemediationCandidateDTO candidate = remediationService.getCandidateByFinding(findingId, username);
        return ResponseEntity.ok(
                Response.<RemediationCandidateDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidate)
                        .message(candidate != null ? "Candidate found!" : "No candidate generated for this finding yet.")
                        .build()
        );
    }

    @Operation(summary = "List candidate patches for a scan job")
    @GetMapping("/by-scan/{scanId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationCandidateDTO>>> getCandidatesByScan(@PathVariable UUID scanId) {
        String username = getAuthenticatedUsername();
        List<RemediationCandidateDTO> candidates = remediationService.getCandidatesByScan(scanId, username);
        return ResponseEntity.ok(
                Response.<List<RemediationCandidateDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidates)
                        .message("Candidate patches retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "List candidate patches for a Qube")
    @GetMapping("/by-qube/{qubeId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationCandidateDTO>>> getCandidatesByQube(@PathVariable UUID qubeId) {
        String username = getAuthenticatedUsername();
        List<RemediationCandidateDTO> candidates = remediationService.getCandidatesByQube(qubeId, username);
        return ResponseEntity.ok(
                Response.<List<RemediationCandidateDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(candidates)
                        .message("Candidate patches retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get user remediation history")
    @GetMapping("/history")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationCandidateDTO>>> getRemediationHistory() {
        String username = getAuthenticatedUsername();
        List<RemediationCandidateDTO> history = remediationService.getRemediationHistory(username);
        return ResponseEntity.ok(
                Response.<List<RemediationCandidateDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(history)
                        .message("Remediation history retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get user active pull requests")
    @GetMapping("/pull-requests")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationCandidateDTO>>> getPullRequests() {
        String username = getAuthenticatedUsername();
        List<RemediationCandidateDTO> prs = remediationService.getPullRequests(username);
        return ResponseEntity.ok(
                Response.<List<RemediationCandidateDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(prs)
                        .message("Remediation pull requests retrieved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get post-merge verification status and details for candidate")
    @GetMapping("/{id}/post-merge")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<PostMergeVerificationJobDTO>> getPostMergeJob(@PathVariable UUID id) {
        PostMergeVerificationJobDTO job = postMergeVerificationService.getJobForCandidate(id).orElse(null);
        return ResponseEntity.ok(
                Response.<PostMergeVerificationJobDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(job)
                        .message(job != null ? "Post-merge verification job retrieved" : "No post-merge job found for candidate")
                        .build()
        );
    }

    @Operation(summary = "Get regressions introduced by candidate PR")
    @GetMapping("/{id}/regressions")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationRegressionDTO>>> getRegressions(@PathVariable UUID id) {
        List<RemediationRegressionDTO> regressions = postMergeVerificationService.getRegressionsForCandidate(id);
        return ResponseEntity.ok(
                Response.<List<RemediationRegressionDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(regressions)
                        .message("Remediation regressions retrieved")
                        .build()
        );
    }

    @Operation(summary = "Get security and remediation metrics for a Qube")
    @GetMapping("/qubes/{qubeId}/metrics")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<SecurityMetricsDTO>> getSecurityMetrics(@PathVariable UUID qubeId) {
        SecurityMetricsDTO metrics = remediationMetricsService.getMetrics(qubeId);
        return ResponseEntity.ok(
                Response.<SecurityMetricsDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(metrics)
                        .message("Security metrics retrieved successfully")
                        .build()
        );
    }

    @Operation(summary = "Get scan schedule for a Qube")
    @GetMapping("/qubes/{qubeId}/schedule")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<ScanScheduleDTO>> getScanSchedule(@PathVariable UUID qubeId) {
        ScanScheduleDTO schedule = scheduledScanService.getSchedule(qubeId);
        return ResponseEntity.ok(
                Response.<ScanScheduleDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(schedule)
                        .message("Scan schedule retrieved successfully")
                        .build()
        );
    }

    @Operation(summary = "Update scan schedule for a Qube")
    @PutMapping("/qubes/{qubeId}/schedule")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<ScanScheduleDTO>> updateScanSchedule(
            @PathVariable UUID qubeId,
            @Valid @RequestBody ScanScheduleRequestDTO request) {
        ScanScheduleDTO schedule = scheduledScanService.updateSchedule(qubeId, request);
        return ResponseEntity.ok(
                Response.<ScanScheduleDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(schedule)
                        .message("Scan schedule updated successfully")
                        .build()
        );
    }

    @Operation(summary = "Trigger scheduled scan immediately for a Qube")
    @PostMapping("/qubes/{qubeId}/schedule/run-now")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<ScanJobResponseDTO>> triggerScheduledScanNow(@PathVariable UUID qubeId) {
        ScanJobResponseDTO scanJob = scheduledScanService.triggerScanNow(qubeId);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(
                Response.<ScanJobResponseDTO>builder()
                        .success(true)
                        .status(HttpStatus.ACCEPTED.value())
                        .data(scanJob)
                        .message("Scheduled scan triggered successfully")
                        .build()
        );
    }

    private String getAuthenticatedUsername() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
}

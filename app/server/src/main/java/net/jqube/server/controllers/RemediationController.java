package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import net.jqube.server.dtos.remediation.*;
import net.jqube.server.responses.Response;
import net.jqube.server.services.remediation.RemediationService;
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

    private String getAuthenticatedUsername() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
}

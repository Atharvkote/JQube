package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import net.jqube.server.dtos.remediation.*;
import net.jqube.server.responses.Response;
import net.jqube.server.services.remediation.RemediationCampaignService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/campaigns", "/api/v1/remediation-campaigns"})
@RequiredArgsConstructor
@Tag(name = "Remediation Campaigns", description = "Repository-Centric Multi-Finding Remediation Campaigns")
@SecurityRequirement(name = "bearerAuth")
public class RemediationCampaignController {

    private final RemediationCampaignService remediationCampaignService;

    @Operation(summary = "Create repository remediation campaign across multiple findings")
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCampaignDTO>> createCampaign(
            @Valid @RequestBody CreateCampaignRequestDTO request) {
        String username = getAuthenticatedUsername();
        RemediationCampaignDTO campaign = remediationCampaignService.createCampaign(request, username);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                Response.<RemediationCampaignDTO>builder()
                        .success(true)
                        .status(HttpStatus.CREATED.value())
                        .data(campaign)
                        .message("Remediation campaign created successfully with " + campaign.totalFindings() + " findings.")
                        .build()
        );
    }

    @Operation(summary = "Get remediation campaign by ID")
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<RemediationCampaignDTO>> getCampaign(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        RemediationCampaignDTO campaign = remediationCampaignService.getCampaign(id, username);
        return ResponseEntity.ok(
                Response.<RemediationCampaignDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(campaign)
                        .message("Campaign retrieved successfully.")
                        .build()
        );
    }

    @Operation(summary = "List remediation campaigns for a Qube")
    @GetMapping("/qube/{qubeId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<RemediationCampaignDTO>>> getCampaignsByQube(@PathVariable UUID qubeId) {
        String username = getAuthenticatedUsername();
        List<RemediationCampaignDTO> campaigns = remediationCampaignService.getCampaignsByQube(qubeId, username);
        return ResponseEntity.ok(
                Response.<List<RemediationCampaignDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(campaigns)
                        .message("Retrieved " + campaigns.size() + " campaigns for Qube.")
                        .build()
        );
    }

    @Operation(summary = "Get campaign findings")
    @GetMapping("/{id}/findings")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<CampaignFindingDTO>>> getCampaignFindings(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        List<CampaignFindingDTO> findings = remediationCampaignService.getCampaignFindings(id, username);
        return ResponseEntity.ok(
                Response.<List<CampaignFindingDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(findings)
                        .message("Campaign findings retrieved successfully.")
                        .build()
        );
    }

    @Operation(summary = "Get campaign multi-file changes")
    @GetMapping("/{id}/changes")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<CampaignChangeDTO>>> getCampaignChanges(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        List<CampaignChangeDTO> changes = remediationCampaignService.getCampaignChanges(id, username);
        return ResponseEntity.ok(
                Response.<List<CampaignChangeDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(changes)
                        .message("Campaign changes retrieved successfully.")
                        .build()
        );
    }

    @Operation(summary = "Get campaign verification evidence")
    @GetMapping("/{id}/verification")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<CampaignEvidenceDTO>>> getCampaignEvidence(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        List<CampaignEvidenceDTO> evidence = remediationCampaignService.getCampaignEvidence(id, username);
        return ResponseEntity.ok(
                Response.<List<CampaignEvidenceDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(evidence)
                        .message("Campaign verification evidence retrieved successfully.")
                        .build()
        );
    }

    @Operation(summary = "Generate or regenerate patches for campaign")
    @PostMapping("/{id}/generate")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCampaignDTO>> generateCampaignPatches(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        RemediationCampaignDTO campaign = remediationCampaignService.generateCampaignPatches(id, username);
        return ResponseEntity.ok(
                Response.<RemediationCampaignDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(campaign)
                        .message("Campaign patches generated.")
                        .build()
        );
    }

    @Operation(summary = "Trigger independent Evidence Gate verification for campaign")
    @PostMapping("/{id}/verify")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCampaignDTO>> verifyCampaign(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        RemediationCampaignDTO campaign = remediationCampaignService.triggerCampaignVerification(id, username);
        return ResponseEntity.ok(
                Response.<RemediationCampaignDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(campaign)
                        .message("Campaign verification completed.")
                        .build()
        );
    }

    @Operation(summary = "Approve verified campaign for delivery")
    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCampaignDTO>> approveCampaign(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        RemediationCampaignDTO campaign = remediationCampaignService.approveCampaign(id, username);
        return ResponseEntity.ok(
                Response.<RemediationCampaignDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(campaign)
                        .message("Campaign approved successfully.")
                        .build()
        );
    }

    @Operation(summary = "Deliver verified campaign as a single GitHub Pull Request")
    @PostMapping("/{id}/pull-request")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<RemediationCampaignDTO>> createPullRequest(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        RemediationCampaignDTO campaign = remediationCampaignService.createCampaignPullRequest(id, username);
        return ResponseEntity.ok(
                Response.<RemediationCampaignDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(campaign)
                        .message("Campaign Pull Request created: " + campaign.pullRequestUrl())
                        .build()
        );
    }

    @Operation(summary = "Get campaign root-cause analysis and correlated findings")
    @GetMapping("/{id}/analysis")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<java.util.Map<String, Object>>> getCampaignAnalysis(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        java.util.Map<String, Object> analysis = remediationCampaignService.getCampaignAnalysis(id, username);
        return ResponseEntity.ok(
                Response.<java.util.Map<String, Object>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(analysis)
                        .message("Campaign analysis retrieved successfully.")
                        .build()
        );
    }

    @Operation(summary = "Get unified remediation plan and dependency-ordered tasks")
    @GetMapping("/{id}/plan")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<java.util.Map<String, Object>>> getCampaignPlan(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        java.util.Map<String, Object> plan = remediationCampaignService.getCampaignPlan(id, username);
        return ResponseEntity.ok(
                Response.<java.util.Map<String, Object>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(plan)
                        .message("Campaign plan retrieved successfully.")
                        .build()
        );
    }

    @Operation(summary = "Get repository intelligence fingerprint")
    @GetMapping("/qube/{qubeId}/fingerprint")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<java.util.Map<String, Object>>> getRepositoryFingerprint(@PathVariable UUID qubeId) {
        String username = getAuthenticatedUsername();
        java.util.Map<String, Object> fp = remediationCampaignService.getRepositoryFingerprint(qubeId, username);
        return ResponseEntity.ok(
                Response.<java.util.Map<String, Object>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(fp)
                        .message("Repository fingerprint retrieved successfully.")
                        .build()
        );
    }

    private String getAuthenticatedUsername() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
}

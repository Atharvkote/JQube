package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import net.jqube.server.dtos.remediation.BaselineComparisonResult;
import net.jqube.server.dtos.remediation.PolicyExceptionDTO;
import net.jqube.server.dtos.remediation.SecurityPolicyDTO;
import net.jqube.server.models.remediation.VerificationAuditEvent;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.repositories.ScanFindingRepository;
import net.jqube.server.repositories.VerificationAuditEventRepository;
import net.jqube.server.responses.Response;
import net.jqube.server.services.remediation.PolicyExceptionService;
import net.jqube.server.services.remediation.SecurityPolicyService;
import net.jqube.server.services.remediation.VerificationBaselineService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/governance")
@RequiredArgsConstructor
@Tag(name = "Security Governance", description = "Evidence Gate Policies, Exceptions, Baselines and Audit History")
@SecurityRequirement(name = "bearerAuth")
public class SecurityGovernanceController {

    private final SecurityPolicyService policyService;
    private final PolicyExceptionService exceptionService;
    private final VerificationBaselineService baselineService;
    private final VerificationAuditEventRepository auditEventRepository;
    private final ScanFindingRepository findingRepository;

    // --- POLICIES ---

    @Operation(summary = "Get policies for a Qube")
    @GetMapping("/policies/qube/{qubeId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<SecurityPolicyDTO>>> getPoliciesForQube(@PathVariable UUID qubeId) {
        List<SecurityPolicyDTO> list = policyService.getPoliciesForQube(qubeId);
        return ResponseEntity.ok(Response.<List<SecurityPolicyDTO>>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(list)
                .message("Retrieved security policies")
                .build());
    }

    @Operation(summary = "Get effective active policy for a Qube")
    @GetMapping("/policies/qube/{qubeId}/effective")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<SecurityPolicyDTO>> getEffectivePolicy(@PathVariable UUID qubeId) {
        SecurityPolicyDTO policy = policyService.getEffectivePolicyForQube(qubeId);
        return ResponseEntity.ok(Response.<SecurityPolicyDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(policy)
                .message("Retrieved effective security policy")
                .build());
    }

    @Operation(summary = "Create security policy")
    @PostMapping("/policies")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<SecurityPolicyDTO>> createPolicy(@RequestBody SecurityPolicyDTO request) {
        String username = getAuthenticatedUsername();
        SecurityPolicyDTO created = policyService.createPolicy(request, username);
        return ResponseEntity.status(HttpStatus.CREATED).body(Response.<SecurityPolicyDTO>builder()
                .success(true)
                .status(HttpStatus.CREATED.value())
                .data(created)
                .message("Security policy created")
                .build());
    }

    @Operation(summary = "Update security policy")
    @PutMapping("/policies/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<SecurityPolicyDTO>> updatePolicy(
            @PathVariable UUID id, @RequestBody SecurityPolicyDTO request) {
        String username = getAuthenticatedUsername();
        SecurityPolicyDTO updated = policyService.updatePolicy(id, request, username);
        return ResponseEntity.ok(Response.<SecurityPolicyDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(updated)
                .message("Security policy updated")
                .build());
    }

    @Operation(summary = "Delete security policy")
    @DeleteMapping("/policies/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Response<Void>> deletePolicy(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        policyService.deletePolicy(id, username);
        return ResponseEntity.ok(Response.<Void>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .message("Security policy deleted")
                .build());
    }

    // --- POLICY EXCEPTIONS (FALSE POSITIVES & ACCEPTED RISK) ---

    @Operation(summary = "Get policy exceptions for a Qube")
    @GetMapping("/exceptions/qube/{qubeId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<PolicyExceptionDTO>>> getExceptionsForQube(@PathVariable UUID qubeId) {
        List<PolicyExceptionDTO> exceptions = exceptionService.getExceptionsForQube(qubeId);
        return ResponseEntity.ok(Response.<List<PolicyExceptionDTO>>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(exceptions)
                .message("Retrieved policy exceptions")
                .build());
    }

    @Operation(summary = "Get policy exceptions for a finding")
    @GetMapping("/exceptions/finding/{findingId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<PolicyExceptionDTO>>> getExceptionsForFinding(@PathVariable UUID findingId) {
        List<PolicyExceptionDTO> exceptions = exceptionService.getExceptionsForFinding(findingId);
        return ResponseEntity.ok(Response.<List<PolicyExceptionDTO>>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(exceptions)
                .message("Retrieved finding policy exceptions")
                .build());
    }

    public record CreatePolicyExceptionRequest(
            UUID qubeId,
            UUID findingId,
            String exceptionType,
            String reason,
            String justification,
            Instant expiresAt
    ) {}

    @Operation(summary = "Create false positive or accepted risk policy exception")
    @PostMapping("/exceptions")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<PolicyExceptionDTO>> createException(@RequestBody CreatePolicyExceptionRequest request) {
        String username = getAuthenticatedUsername();
        PolicyExceptionDTO exception = exceptionService.createException(
                request.qubeId(),
                request.findingId(),
                request.exceptionType(),
                request.reason(),
                request.justification(),
                request.expiresAt(),
                username
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(Response.<PolicyExceptionDTO>builder()
                .success(true)
                .status(HttpStatus.CREATED.value())
                .data(exception)
                .message("Policy exception created successfully")
                .build());
    }

    @Operation(summary = "Revoke policy exception")
    @DeleteMapping("/exceptions/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<PolicyExceptionDTO>> revokeException(@PathVariable UUID id) {
        String username = getAuthenticatedUsername();
        PolicyExceptionDTO revoked = exceptionService.revokeException(id, username);
        return ResponseEntity.ok(Response.<PolicyExceptionDTO>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(revoked)
                .message("Policy exception revoked and finding reopened")
                .build());
    }

    // --- BASELINE COMPARISON ---

    @Operation(summary = "Compare current repository scan findings with baseline")
    @GetMapping("/baseline/qube/{qubeId}/compare")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<BaselineComparisonResult>> compareWithBaseline(
            @PathVariable UUID qubeId,
            @RequestParam(defaultValue = "main") String branch,
            @RequestParam(defaultValue = "HEAD") String commitSha
    ) {
        List<ScanFinding> currentFindings = findingRepository.findByQubeId(qubeId);
        BaselineComparisonResult result = baselineService.compareWithBaseline(qubeId, branch, commitSha, currentFindings);
        return ResponseEntity.ok(Response.<BaselineComparisonResult>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(result)
                .message("Baseline comparison computed successfully")
                .build());
    }

    // --- AUDIT TRAIL ---

    @Operation(summary = "Get verification and policy audit log for a Qube")
    @GetMapping("/audit/qube/{qubeId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<VerificationAuditEvent>>> getAuditLog(@PathVariable UUID qubeId) {
        List<VerificationAuditEvent> events = auditEventRepository.findByQubeIdOrderByCreatedAtDesc(qubeId);
        return ResponseEntity.ok(Response.<List<VerificationAuditEvent>>builder()
                .success(true)
                .status(HttpStatus.OK.value())
                .data(events)
                .message("Retrieved verification audit log")
                .build());
    }

    private String getAuthenticatedUsername() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
}

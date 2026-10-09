package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import net.jqube.server.dtos.remediation.AIFindingAnalysisDTO;
import net.jqube.server.dtos.remediation.SecurityReportDTO;
import net.jqube.server.dtos.remediation.VulnerabilityIntelligenceDTO;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.ScanFinding;
import net.jqube.server.models.scans.ScanJob;
import net.jqube.server.repositories.QubeMemberRepository;
import net.jqube.server.repositories.ScanFindingRepository;
import net.jqube.server.repositories.ScanJobRepository;
import net.jqube.server.repositories.UserRepository;
import net.jqube.server.responses.Response;
import net.jqube.server.services.remediation.AISecurityAnalysisAgent;
import net.jqube.server.services.remediation.SecurityReportService;
import net.jqube.server.services.remediation.VulnerabilityIntelligenceService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/scans")
@RequiredArgsConstructor
@Tag(name = "Security Reports & Intelligence", description = "Vulnerability Intelligence, AI Analysis, and DevSecOps Security Report operations")
@SecurityRequirement(name = "bearerAuth")
public class SecurityReportController {

    private final SecurityReportService securityReportService;
    private final VulnerabilityIntelligenceService vulnerabilityIntelligenceService;
    private final AISecurityAnalysisAgent aiSecurityAnalysisAgent;
    private final ScanJobRepository scanJobRepository;
    private final ScanFindingRepository scanFindingRepository;
    private final net.jqube.server.repositories.QubeRepository qubeRepository;
    private final UserRepository userRepository;
    private final QubeMemberRepository qubeMemberRepository;

    @Operation(summary = "Get comprehensive security report for a scan job")
    @GetMapping("/{scanId}/report")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<SecurityReportDTO>> getSecurityReport(@PathVariable UUID scanId) {
        verifyScanAccess(scanId);
        SecurityReportDTO report = securityReportService.getSecurityReport(scanId);
        return ResponseEntity.ok(
                Response.<SecurityReportDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(report)
                        .message("Security report generated successfully!")
                        .build()
        );
    }

    @Operation(summary = "Download standalone HTML security report document")
    @GetMapping(value = "/{scanId}/report/html", produces = MediaType.TEXT_HTML_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<String> downloadHtmlReport(@PathVariable UUID scanId) {
        verifyScanAccess(scanId);
        String html = securityReportService.generateHtmlReport(scanId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"jqube-security-report-" + scanId + ".html\"")
                .body(html);
    }

    @Operation(summary = "Download CSV export of security report findings")
    @GetMapping(value = "/{scanId}/report/csv", produces = "text/csv")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<byte[]> downloadCsvReport(@PathVariable UUID scanId) {
        verifyScanAccess(scanId);
        byte[] csv = securityReportService.generateCsvReport(scanId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"jqube-findings-" + scanId + ".csv\"")
                .body(csv);
    }

    @Operation(summary = "Get vulnerability intelligence (CVE/CVSS/CWE/KEV) for a finding")
    @GetMapping("/{scanId}/findings/{findingId}/intelligence")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<VulnerabilityIntelligenceDTO>> getFindingIntelligence(
            @PathVariable UUID scanId,
            @PathVariable UUID findingId) {
        verifyScanAccess(scanId);
        ScanFinding finding = scanFindingRepository.findById(findingId)
                .orElseThrow(() -> new IllegalArgumentException("Scan finding not found: " + findingId));
        VulnerabilityIntelligenceDTO intel = vulnerabilityIntelligenceService.getIntelligenceForFinding(finding);
        return ResponseEntity.ok(
                Response.<VulnerabilityIntelligenceDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(intel)
                        .message("Vulnerability intelligence resolved successfully!")
                        .build()
        );
    }

    @Operation(summary = "Trigger AI vulnerability root cause & scenario analysis for a finding")
    @PostMapping("/{scanId}/findings/{findingId}/analyze")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<AIFindingAnalysisDTO>> analyzeFinding(
            @PathVariable UUID scanId,
            @PathVariable UUID findingId) {
        ScanJob scanJob = verifyScanAccess(scanId);
        ScanFinding finding = scanFindingRepository.findById(findingId)
                .orElseThrow(() -> new IllegalArgumentException("Scan finding not found: " + findingId));

        Qube qube = qubeRepository.findById(scanJob.getQubeId()).orElse(null);
        AIFindingAnalysisDTO analysis = aiSecurityAnalysisAgent.analyzeFinding(finding, qube);
        return ResponseEntity.ok(
                Response.<AIFindingAnalysisDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(analysis)
                        .message("AI vulnerability analysis completed successfully!")
                        .build()
        );
    }

    private ScanJob verifyScanAccess(UUID scanId) {
        ScanJob scanJob = scanJobRepository.findById(scanId)
                .orElseThrow(() -> new IllegalArgumentException("Scan job not found: " + scanId));

        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new SecurityException("User not authenticated"));

        boolean isAdmin = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "ROLE_ADMIN".equals(r.getName()) || "ADMIN".equals(r.getName()));
        if (isAdmin) {
            return scanJob;
        }

        UUID qubeId = scanJob.getQubeId();
        boolean isMember = qubeMemberRepository.findByQubeIdAndUserIdAndActiveTrue(qubeId, user.getId()).isPresent();
        if (!isMember) {
            throw new AccessDeniedException("Access denied to scan job " + scanId + " for Qube " + qubeId);
        }

        return scanJob;
    }
}

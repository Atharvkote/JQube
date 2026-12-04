package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import net.jqube.server.dtos.requests.ScanRequestDTO;
import net.jqube.server.dtos.responses.*;
import net.jqube.server.responses.Response;
import net.jqube.server.services.scan.ScanService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/qubes", "/api/v1/scans"})
@RequiredArgsConstructor
@Tag(name = "Scan", description = "Scan job lifecycle operations")
@SecurityRequirement(name = "bearerAuth")
public class ScanController {

    private final ScanService scanService;

    @Operation(
            summary = "Start a new scan for a Qube",
            description = "Creates a scan job for the specified Qube. Returns 202 Accepted with the created job details."
    )
    @PostMapping("/{qubeId}/scans")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER')")
    public ResponseEntity<Response<ScanJobResponseDTO>> startScan(
            @PathVariable UUID qubeId,
            @Valid @RequestBody ScanRequestDTO request) {

        ScanJobResponseDTO result = scanService.startScan(qubeId, request);
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(
                        Response.<ScanJobResponseDTO>builder()
                                .success(true)
                                .status(HttpStatus.ACCEPTED.value())
                                .data(result)
                                .message("Scan job created successfully!")
                                .build()
                );
    }

    @Operation(summary = "Get all scans across all accessible Qubes")
    @GetMapping("/scans")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanSummaryResponseDTO>>> getAllScans() {
        List<ScanSummaryResponseDTO> result = scanService.getAllScans();
        return ResponseEntity.ok(
                Response.<List<ScanSummaryResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("All scans fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get scans for a specific Qube")
    @GetMapping("/{qubeId}/scans")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanSummaryResponseDTO>>> getQubeScans(@PathVariable UUID qubeId) {
        List<ScanSummaryResponseDTO> result = scanService.getQubeScans(qubeId);
        return ResponseEntity.ok(
                Response.<List<ScanSummaryResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Qube scans fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get scan job summary")
    @GetMapping("/scans/{jobId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<ScanJobResponseDTO>> getScanJob(@PathVariable UUID jobId) {
        ScanJobResponseDTO result = scanService.getScanJob(jobId);
        return ResponseEntity.ok(
                Response.<ScanJobResponseDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Scan job fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get full scan job details with tool runs and findings")
    @GetMapping("/scans/{jobId}/detail")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<ScanDetailResponseDTO>> getScanJobDetail(@PathVariable UUID jobId) {
        ScanDetailResponseDTO result = scanService.getScanJobDetail(jobId);
        return ResponseEntity.ok(
                Response.<ScanDetailResponseDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Scan job details fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get latest scan job details for a Qube")
    @GetMapping("/{qubeId}/scans/latest")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<ScanDetailResponseDTO>> getLatestScanForQube(@PathVariable UUID qubeId) {
        ScanDetailResponseDTO result = scanService.getLatestScanForQube(qubeId);
        return ResponseEntity.ok(
                Response.<ScanDetailResponseDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Latest scan job fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get all security findings across all accessible Qubes")
    @GetMapping("/findings")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanFindingResponseDTO>>> getAllFindings() {
        List<ScanFindingResponseDTO> result = scanService.getAllFindings();
        return ResponseEntity.ok(
                Response.<List<ScanFindingResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Security findings fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get security findings for a specific Qube")
    @GetMapping("/{qubeId}/findings")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanFindingResponseDTO>>> getQubeFindings(
            @PathVariable UUID qubeId,
            @RequestParam(required = false) String scanner) {
        List<ScanFindingResponseDTO> result = (scanner != null && !scanner.isBlank())
                ? scanService.getQubeFindings(qubeId, scanner)
                : scanService.getQubeFindings(qubeId);
        return ResponseEntity.ok(
                Response.<List<ScanFindingResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Qube findings fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get security finding details by ID")
    @GetMapping("/findings/{findingId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<ScanFindingResponseDTO>> getFindingById(@PathVariable UUID findingId) {
        ScanFindingResponseDTO result = scanService.getFindingById(findingId);
        return ResponseEntity.ok(
                Response.<ScanFindingResponseDTO>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Finding fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get security findings for a scan job")
    @GetMapping("/scans/{jobId}/findings")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanFindingResponseDTO>>> getScanFindings(
            @PathVariable UUID jobId,
            @RequestParam(required = false) String scanner) {
        List<ScanFindingResponseDTO> result = (scanner != null && !scanner.isBlank())
                ? scanService.getScanFindings(jobId, scanner)
                : scanService.getScanFindings(jobId);
        return ResponseEntity.ok(
                Response.<List<ScanFindingResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Scan findings fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get tool run executions for a scan job")
    @GetMapping("/scans/{jobId}/tools")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanToolRunResponseDTO>>> getScanToolRuns(@PathVariable UUID jobId) {
        List<ScanToolRunResponseDTO> result = scanService.getScanToolRuns(jobId);
        return ResponseEntity.ok(
                Response.<List<ScanToolRunResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Scan tool runs fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get historical logs for a scan job")
    @GetMapping("/scans/{jobId}/logs")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanLogResponseDTO>>> getScanLogs(
            @PathVariable UUID jobId,
            @RequestParam(required = false) String scanner) {
        List<ScanLogResponseDTO> result = (scanner != null && !scanner.isBlank())
                ? scanService.getScanLogs(jobId, scanner)
                : scanService.getScanLogs(jobId);
        return ResponseEntity.ok(
                Response.<List<ScanLogResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Scan logs fetched successfully!")
                        .build()
        );
    }

    @Operation(summary = "Get all historical logs for a Qube")
    @GetMapping("/{qubeId}/logs")
    @PreAuthorize("hasAnyRole('ADMIN', 'USER', 'VIEWER')")
    public ResponseEntity<Response<List<ScanLogResponseDTO>>> getQubeLogs(
            @PathVariable UUID qubeId,
            @RequestParam(required = false) String scanner) {
        List<ScanLogResponseDTO> result = (scanner != null && !scanner.isBlank())
                ? scanService.getQubeLogs(qubeId, scanner)
                : scanService.getQubeLogs(qubeId);
        return ResponseEntity.ok(
                Response.<List<ScanLogResponseDTO>>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .data(result)
                        .message("Qube logs fetched successfully!")
                        .build()
        );
    }
}

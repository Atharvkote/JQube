package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Hidden;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.responses.ScanIngestionResponseDTO;
import net.jqube.server.dtos.scans.*;
import net.jqube.server.enums.ScanStatus;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.exceptions.scans.ConflictingReportException;
import net.jqube.server.exceptions.scans.InvalidReportException;
import net.jqube.server.responses.Response;
import net.jqube.server.services.scan.ScanExecutionCoordinationService;
import net.jqube.server.services.scan.ScanIngestionService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@Slf4j
@Hidden
@RestController
@RequestMapping("/api/v1/internal/scans")
@RequiredArgsConstructor
@PreAuthorize("hasRole('INTERNAL_SERVICE')")
public class InternalScanController {

    private final ScanIngestionService scanIngestionService;
    private final ScanExecutionCoordinationService coordinationService;

    private static final long MAX_PAYLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

    @PutMapping("/{scanId}/status")
    public ResponseEntity<Response<Void>> updateStatus(
            @PathVariable UUID scanId,
            @RequestParam ScanStatus status
    ) {
        log.info("Received internal scan status update: scanId={}, status={}", scanId, status);
        scanIngestionService.updateScanStatus(scanId, status);
        return ResponseEntity.ok(
                Response.<Void>builder()
                        .success(true)
                        .status(HttpStatus.OK.value())
                        .message("Scan status updated to " + status)
                        .build()
        );
    }

    @PostMapping("/{scanId}/claim")
    public ResponseEntity<Response<ScanClaimResponseDTO>> claimJob(
            @PathVariable UUID scanId,
            @Valid @RequestBody ScanClaimRequestDTO request
    ) {
        log.info("Received job claim request: scanId={}, workerId={}", scanId, request.workerId());
        ScanClaimResponseDTO response = coordinationService.claimJob(scanId, request);
        HttpStatus status = response.claimed() ? HttpStatus.OK : HttpStatus.CONFLICT;
        return ResponseEntity.status(status)
                .body(
                        Response.<ScanClaimResponseDTO>builder()
                                .success(response.claimed())
                                .status(status.value())
                                .data(response)
                                .message(response.message())
                                .build()
                );
    }

    @PostMapping("/{scanId}/heartbeat")
    public ResponseEntity<Response<ScanHeartbeatResponseDTO>> heartbeat(
            @PathVariable UUID scanId,
            @Valid @RequestBody ScanHeartbeatRequestDTO request
    ) {
        ScanHeartbeatResponseDTO response = coordinationService.renewHeartbeat(scanId, request);
        HttpStatus status = response.renewed() ? HttpStatus.OK : HttpStatus.CONFLICT;
        return ResponseEntity.status(status)
                .body(
                        Response.<ScanHeartbeatResponseDTO>builder()
                                .success(response.renewed())
                                .status(status.value())
                                .data(response)
                                .message(response.message())
                                .build()
                );
    }

    @PostMapping("/{scanId}/release")
    public ResponseEntity<Response<ScanReleaseResponseDTO>> releaseClaim(
            @PathVariable UUID scanId,
            @Valid @RequestBody ScanReleaseRequestDTO request
    ) {
        ScanReleaseResponseDTO response = coordinationService.releaseClaim(scanId, request);
        return ResponseEntity.ok(
                Response.<ScanReleaseResponseDTO>builder()
                        .success(response.released())
                        .status(HttpStatus.OK.value())
                        .data(response)
                        .message(response.message())
                        .build()
        );
    }

    @PostMapping("/{scanId}/report")
    public ResponseEntity<Response<ScanIngestionResponseDTO>> ingestReport(
            @PathVariable UUID scanId,
            @Valid @RequestBody ScanReportDTO report,
            HttpServletRequest request
    ) {
        long contentLength = request.getContentLengthLong();
        if (contentLength > MAX_PAYLOAD_BYTES) {
            log.warn("Rejected oversized scan report: scanId={}, length={}", scanId, contentLength);
            return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                    .body(
                            Response.<ScanIngestionResponseDTO>builder()
                                    .success(false)
                                    .status(HttpStatus.PAYLOAD_TOO_LARGE.value())
                                    .message("Report payload exceeds maximum allowed size of 50MB")
                                    .build()
                    );
        }

        try {
            ScanIngestionResponseDTO result = scanIngestionService.ingestReport(scanId, report);
            HttpStatus httpStatus = "ALREADY_INGESTED".equals(result.status()) ? HttpStatus.OK : HttpStatus.CREATED;
            return ResponseEntity.status(httpStatus)
                    .body(
                            Response.<ScanIngestionResponseDTO>builder()
                                    .success(true)
                                    .status(httpStatus.value())
                                    .data(result)
                                    .message(result.message())
                                    .build()
                    );
        } catch (InvalidReportException e) {
            log.warn("Invalid scan report rejected for scanId={}: {}", scanId, e.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(
                            Response.<ScanIngestionResponseDTO>builder()
                                    .success(false)
                                    .status(HttpStatus.BAD_REQUEST.value())
                                    .data(ScanIngestionResponseDTO.failure(scanId, e.getMessage()))
                                    .message(e.getMessage())
                                    .build()
                    );
        } catch (ConflictingReportException e) {
            log.warn("Conflicting duplicate report rejected for scanId={}: {}", scanId, e.getMessage());
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(
                            Response.<ScanIngestionResponseDTO>builder()
                                    .success(false)
                                    .status(HttpStatus.CONFLICT.value())
                                    .data(ScanIngestionResponseDTO.failure(scanId, e.getMessage()))
                                    .message(e.getMessage())
                                    .build()
                    );
        } catch (QubeNotFoundException e) {
            log.warn("Scan job not found for scanId={}: {}", scanId, e.getMessage());
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(
                            Response.<ScanIngestionResponseDTO>builder()
                                    .success(false)
                                    .status(HttpStatus.NOT_FOUND.value())
                                    .data(ScanIngestionResponseDTO.failure(scanId, e.getMessage()))
                                    .message(e.getMessage())
                                    .build()
                    );
        } catch (Exception e) {
            log.error("Internal error ingesting scan report for scanId={}: {}", scanId, e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(
                            Response.<ScanIngestionResponseDTO>builder()
                                    .success(false)
                                    .status(HttpStatus.INTERNAL_SERVER_ERROR.value())
                                    .data(ScanIngestionResponseDTO.failure(scanId, "An unexpected error occurred during report ingestion"))
                                    .message("Internal server error")
                                    .build()
                    );
        }
    }
}

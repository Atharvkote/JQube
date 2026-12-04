package net.jqube.server.controllers;

import io.swagger.v3.oas.annotations.Hidden;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.VerificationExecutionReportDTO;
import net.jqube.server.dtos.remediation.VerificationRunDTO;
import net.jqube.server.responses.Response;
import net.jqube.server.services.remediation.RemediationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@Slf4j
@Hidden
@RestController
@RequestMapping("/api/v1/internal/remediations")
@RequiredArgsConstructor
@PreAuthorize("hasRole('INTERNAL_SERVICE')")
public class InternalRemediationController {

    private final RemediationService remediationService;

    @PostMapping("/{candidateId}/verification-report")
    public ResponseEntity<Response<VerificationRunDTO>> ingestVerificationReport(
            @PathVariable UUID candidateId,
            @Valid @RequestBody VerificationExecutionReportDTO report
    ) {
        log.info("Received internal verification report for candidateId={}, patchHash={}",
                candidateId, report.patchHash());

        VerificationRunDTO run = remediationService.ingestVerificationReport(candidateId, report);

        return ResponseEntity.status(HttpStatus.CREATED).body(
                Response.<VerificationRunDTO>builder()
                        .success(true)
                        .status(HttpStatus.CREATED.value())
                        .data(run)
                        .message("Verification report ingested and policy evaluated successfully!")
                        .build()
        );
    }
}

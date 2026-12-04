package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.dtos.responses.ScanFindingResponseDTO;

import java.util.List;

@Builder
public record BaselineComparisonResult(
        int totalBaselineFindings,
        int totalCurrentFindings,
        String baselineCommitSha,
        String currentCommitSha,
        String baselineFingerprint,
        List<ScanFindingResponseDTO> resolvedFindings,
        List<ScanFindingResponseDTO> newFindings,
        List<ScanFindingResponseDTO> existingFindings,
        List<ScanFindingResponseDTO> reintroducedFindings,
        List<ScanFindingResponseDTO> severityChangedFindings,
        List<ScanFindingResponseDTO> acceptedRiskFindings
) {}

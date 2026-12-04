package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.util.UUID;

@Builder
public record SecurityMetricsDTO(
        UUID qubeId,
        long totalFindings,
        long openFindings,
        long resolvedFindings,
        long criticalCount,
        long highCount,
        long mediumCount,
        long lowCount,
        long totalRemediations,
        long verifiedResolutions,
        long regressionsCount,
        double remediationSuccessRate,
        Double meanTimeToRemediateHours,
        Double meanTimeToVerifyHours
) {
}

package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.VerificationStatus;

import java.util.List;

@Builder
public record VerificationResultDTO(
        VerificationStatus status,
        boolean syntaxValid,
        boolean scopeValid,
        boolean buildPassed,
        boolean testsPassed,
        boolean rescanPassed,
        int baselineFindingsCount,
        int newFindingsCount,
        int resolvedFindingsCount,
        List<CheckDetail> checks,
        String logs,
        String summary
) {
    @Builder
    public record CheckDetail(
            String name,
            String status, // PASSED, FAILED, SKIPPED
            String message
    ) {}
}

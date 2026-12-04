package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.enums.VerificationStatus;

import java.util.List;
import java.util.UUID;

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
        String summary,
        UUID verificationRunId,
        UUID revisionId,
        Integer revisionNumber,
        PolicyDecision policyDecision,
        String policyDecisionReason,
        String patchHash,
        String evidenceChecksum,
        List<VerificationEvidenceDTO> evidenceList
) {
    @Builder
    public record CheckDetail(
            String name,
            String status, // PASSED, FAILED, SKIPPED, BLOCKED
            String message
    ) {}
}

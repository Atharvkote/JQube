package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.RiskRating;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Builder
public record SecurityReportDTO(
        UUID id,
        UUID scanJobId,
        UUID qubeId,
        String qubeName,
        String repositoryFullName,
        String branch,
        String commitSha,
        Double overallRiskScore,
        RiskRating riskRating,
        String executiveSummary,
        Instant scanCompletedAt,
        List<String> toolsExecuted,
        Integer totalFindings,
        Map<String, Integer> findingsBySeverity,
        Map<String, Integer> findingsByScanner,
        Integer confirmedVulnerabilitiesCount,
        Integer exploitableFindingsCount,
        Integer fixesAvailableCount,
        Integer patchesGeneratedCount,
        Integer patchesVerifiedCount,
        Integer unresolvedCount,
        List<FindingReportItemDTO> findings,
        Instant generatedAt
) {
    @Builder
    public record FindingReportItemDTO(
            UUID id,
            String title,
            String ruleId,
            String toolName,
            String severity,
            String contextualPriority,
            String filePath,
            Integer lineStart,
            Integer lineEnd,
            String cve,
            String cwe,
            Double cvssScore,
            String cvssVector,
            Boolean isKnownExploited,
            String rootCause,
            String attackScenario,
            String recommendedFix,
            Boolean hasCandidatePatch,
            String remediationStatus
    ) {}
}

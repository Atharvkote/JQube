package net.jqube.server.dtos.remediation;

import lombok.Builder;
import net.jqube.server.enums.PostMergeOutcome;

import java.util.List;
import java.util.UUID;

@Builder
public record BaselineComparisonResultDTO(
        PostMergeOutcome outcome,
        UUID targetFindingId,
        String targetFindingRuleId,
        String targetFindingFilePath,
        boolean targetResolved,
        int preExistingFindingCount,
        int postMergeFindingCount,
        int newlyIntroducedCount,
        List<RemediationRegressionDTO> regressions,
        String message
) {
}

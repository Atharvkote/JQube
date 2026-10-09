package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record AIFindingAnalysisDTO(
        UUID id,
        UUID findingId,
        UUID scanJobId,
        UUID qubeId,
        String rootCause,
        String vulnerabilityExplanation,
        String attackScenario,
        String technicalImpact,
        String businessImpact,
        Integer confidenceScore,
        String recommendedFix,
        String verificationPlan,
        String contextualPriority,
        String priorityReasoning,
        String modelProvider,
        String modelVersion,
        Instant createdAt
) {}

package net.jqube.server.dtos.remediation;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

@Builder
public record SecurityPolicyDTO(
        UUID id,
        UUID qubeId,
        String policyName,
        String policyVersion,
        String minSeverityGate,
        boolean requireBuild,
        boolean requireUnitTests,
        boolean requireRescan,
        boolean requireHumanReview,
        int evidenceExpiryDays,
        boolean allowMissingBuild,
        boolean allowMissingTests,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {}

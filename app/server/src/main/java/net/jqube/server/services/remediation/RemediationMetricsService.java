package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.SecurityMetricsDTO;

import java.util.UUID;

public interface RemediationMetricsService {

    SecurityMetricsDTO getMetrics(UUID qubeId);
}

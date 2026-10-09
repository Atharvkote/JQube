package net.jqube.server.services.remediation;

import lombok.Builder;
import net.jqube.server.dtos.remediation.VulnerabilityIntelligenceDTO;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.ScanFinding;
import org.springframework.stereotype.Component;

@Component
public class RiskAssessmentEngine {

    @Builder
    public record RiskAssessmentResult(
            String contextualPriority, // CRITICAL, HIGH, MEDIUM, LOW
            double riskScore,           // 0.0 to 100.0
            String reasoning
    ) {}

    /**
     * Evaluates the contextual remediation priority for a finding based on
     * scanner severity, authoritative CVSS score, CISA KEV exploitation,
     * repository confidentiality, and attack vector exposure.
     */
    public RiskAssessmentResult evaluateRisk(
            ScanFinding finding,
            VulnerabilityIntelligenceDTO intelligence,
            Qube qube
    ) {
        double score = 50.0;
        StringBuilder reasoning = new StringBuilder();

        // 1. Base on scanner severity
        if (finding.getSeverity() != null) {
            switch (finding.getSeverity()) {
                case CRITICAL -> {
                    score += 35.0;
                    reasoning.append("Scanner assigned CRITICAL technical severity. ");
                }
                case HIGH -> {
                    score += 25.0;
                    reasoning.append("Scanner assigned HIGH technical severity. ");
                }
                case MEDIUM -> {
                    score += 10.0;
                    reasoning.append("Scanner assigned MEDIUM severity. ");
                }
                case LOW -> {
                    score -= 15.0;
                    reasoning.append("Scanner assigned LOW severity. ");
                }
            }
        }

        // 2. Adjust for CVSS Base Score
        if (intelligence != null && intelligence.cvssScore() != null) {
            double cvss = intelligence.cvssScore();
            if (cvss >= 9.0) {
                score += 15.0;
                reasoning.append(String.format("Authoritative CVSS base score is %.1f. ", cvss));
            } else if (cvss >= 7.0) {
                score += 8.0;
                reasoning.append(String.format("CVSS base score is %.1f. ", cvss));
            }
        }

        // 3. Known Exploited Vulnerability (CISA KEV) elevates priority immediately
        if (intelligence != null && Boolean.TRUE.equals(intelligence.isKnownExploited())) {
            score += 25.0;
            reasoning.append("CRITICAL: Vulnerability is listed in CISA KEV as actively exploited in the wild! ");
        }

        // 4. Secret / Hardcoded credential exposure
        String tool = finding.getToolName() != null ? finding.getToolName().toUpperCase() : "";
        if ("GITLEAKS".equals(tool) || (finding.getRuleId() != null && finding.getRuleId().toLowerCase().contains("secret"))) {
            score += 20.0;
            reasoning.append("Hardcoded secret or credential token detected; immediate credential rotation required. ");
        }

        // 5. Public repository increases blast radius
        if (qube != null && Boolean.FALSE.equals(qube.getPrivateRepository())) {
            score += 10.0;
            reasoning.append("Repository is PUBLIC; vulnerability exposure is open to external indexing. ");
        }

        // Bound score
        score = Math.max(5.0, Math.min(100.0, score));

        String priority;
        if (score >= 85.0) {
            priority = "CRITICAL";
        } else if (score >= 65.0) {
            priority = "HIGH";
        } else if (score >= 40.0) {
            priority = "MEDIUM";
        } else {
            priority = "LOW";
        }

        return RiskAssessmentResult.builder()
                .contextualPriority(priority)
                .riskScore(Math.round(score * 10.0) / 10.0)
                .reasoning(reasoning.toString().trim())
                .build();
    }
}

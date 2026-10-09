package net.jqube.server.services.remediation.providers;

import net.jqube.server.dtos.remediation.AIFindingAnalysisDTO;
import net.jqube.server.dtos.remediation.RemediationCandidateDTO;
import net.jqube.server.dtos.remediation.VulnerabilityIntelligenceDTO;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.ScanFinding;

public interface AIProvider {

    AIFindingAnalysisDTO analyzeFinding(
            ScanFinding finding,
            Qube qube,
            VulnerabilityIntelligenceDTO intelligence
    );

    RemediationCandidateDTO generatePatch(
            ScanFinding finding,
            Qube qube,
            String instructionOverride,
            String modelPreference
    );

    boolean isAvailable();

    String getProviderName();
}

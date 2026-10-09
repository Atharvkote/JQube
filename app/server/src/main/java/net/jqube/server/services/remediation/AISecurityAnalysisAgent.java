package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.AIFindingAnalysisDTO;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.ScanFinding;

public interface AISecurityAnalysisAgent {

    /**
     * Executes AI-assisted vulnerability analysis on a scan finding,
     * producing root cause analysis, attack scenarios, impact assessments,
     * and a structured verification plan.
     */
    AIFindingAnalysisDTO analyzeFinding(ScanFinding finding, Qube qube);
}

package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.RemediationCandidateDTO;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.scans.ScanFinding;

public interface AIRemediationAgent {

    /**
     * Generates a minimal, verified candidate code patch for the selected scan finding.
     * Computes the unified diff, original snippet, patched snippet, and rationale.
     */
    RemediationCandidateDTO generateCandidatePatch(
            ScanFinding finding,
            Qube qube,
            String instructionOverride,
            String modelProvider
    );
}

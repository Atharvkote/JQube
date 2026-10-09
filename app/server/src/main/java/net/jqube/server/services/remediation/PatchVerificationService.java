package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.VerificationResultDTO;
import net.jqube.server.models.remediation.RemediationCandidate;

public interface PatchVerificationService {

    /**
     * Executes the complete Evidence Gate verification pipeline for a candidate patch:
     * 1. Patch syntax & scope validation
     * 2. Build & test check
     * 3. Security rescan comparison against baseline findings
     * 4. Zero new findings validation
     */
    VerificationResultDTO verifyCandidatePatch(RemediationCandidate candidate);
}

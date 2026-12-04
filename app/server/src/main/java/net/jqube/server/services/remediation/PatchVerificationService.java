package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.RemediationRevisionDTO;
import net.jqube.server.dtos.remediation.VerificationExecutionReportDTO;
import net.jqube.server.dtos.remediation.VerificationResultDTO;
import net.jqube.server.dtos.remediation.VerificationRunDTO;
import net.jqube.server.models.remediation.RemediationCandidate;

import java.util.List;
import java.util.UUID;

public interface PatchVerificationService {

    /**
     * Executes the genuine Evidence Gate verification pipeline for a candidate patch:
     * 1. Creates/resolves immutable RemediationRevision with SHA-256 patch hash
     * 2. Executes genuine checks (Syntax/Scope, Build, Regression Tests, Rescan comparison)
     * 3. Calculates canonical cryptographic evidenceChecksum
     * 4. Evaluates evidence against RemediationPolicyEngine
     * 5. Persists VerificationRun and VerificationEvidence in PostgreSQL
     */
    VerificationResultDTO verifyCandidatePatch(RemediationCandidate candidate);

    VerificationResultDTO dispatchVerificationJob(RemediationCandidate candidate);

    VerificationRunDTO getLatestVerificationRun(UUID candidateId);

    List<RemediationRevisionDTO> getRevisions(UUID candidateId);

    VerificationRunDTO ingestVerificationReport(UUID candidateId, VerificationExecutionReportDTO report);
}

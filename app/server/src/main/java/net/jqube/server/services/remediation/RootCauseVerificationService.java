package net.jqube.server.services.remediation;

import net.jqube.server.enums.EvidenceCheckStatus;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.models.scans.ScanFinding;

public interface RootCauseVerificationService {

    RootCauseVerificationResult verifyRootCause(RemediationCandidate candidate, ScanFinding finding);

    record RootCauseVerificationResult(
            EvidenceCheckStatus status,
            String category,
            String strategyApplied,
            boolean rootCauseAddressed,
            String verificationDetails,
            String outputExcerpt
    ) {}
}

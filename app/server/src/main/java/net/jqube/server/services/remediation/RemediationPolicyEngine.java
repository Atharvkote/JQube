package net.jqube.server.services.remediation;

import net.jqube.server.enums.PolicyDecision;
import net.jqube.server.models.remediation.RemediationRevision;
import net.jqube.server.models.remediation.VerificationRun;

public interface RemediationPolicyEngine {

    PolicyEvaluationResult evaluate(RemediationRevision revision, VerificationRun verificationRun);

    record PolicyEvaluationResult(
            PolicyDecision decision,
            String decisionReason,
            String policyVersion,
            boolean verified,
            boolean requiresHumanReview
    ) {}
}

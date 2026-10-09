package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.CreatePullRequestRequestDTO;
import net.jqube.server.dtos.remediation.PullRequestResponseDTO;
import net.jqube.server.models.auth.User;
import net.jqube.server.models.remediation.RemediationCandidate;

public interface GitAutomationService {

    /**
     * Creates a remediation branch from the base commit, applies the approved patch,
     * commits the changes, pushes to remote GitHub repository, and creates a Pull Request.
     * Enforces strict safety rules: user approval required, verification passed required,
     * no direct commits to main/master.
     */
    PullRequestResponseDTO createRemediationPullRequest(
            RemediationCandidate candidate,
            CreatePullRequestRequestDTO request,
            User currentUser
    );
}

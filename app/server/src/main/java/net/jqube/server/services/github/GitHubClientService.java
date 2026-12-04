package net.jqube.server.services.github;

import java.util.List;
import java.util.Map;

public interface GitHubClientService {

    /**
     * Verifies that the connected GitHub user can access the repository and has push permission.
     */
    Map<String, Object> verifyRepositoryAccess(String owner, String repo, String token);

    /**
     * Resolves the latest commit SHA of a given remote branch.
     */
    String getBranchSha(String owner, String repo, String branch, String token);

    /**
     * Creates a dedicated remote branch from a base commit SHA.
     */
    void createBranch(String owner, String repo, String branchName, String baseSha, String token);

    /**
     * Commits the verified patched file to the specified branch.
     */
    String commitFile(String owner, String repo, String branch, String filePath, String content, String message, String token);

    /**
     * Opens a Pull Request from headBranch to baseBranch.
     */
    Map<String, Object> createPullRequest(String owner, String repo, String headBranch, String baseBranch, String title, String body, String token);

    /**
     * Adds labels to a Pull Request gracefully without failing if a label doesn't exist.
     */
    void addLabels(String owner, String repo, int prNumber, List<String> labels, String token);

    /**
     * Retrieves the current state and commit SHAs of a Pull Request.
     */
    Map<String, Object> getPullRequest(String owner, String repo, int prNumber, String token);
}

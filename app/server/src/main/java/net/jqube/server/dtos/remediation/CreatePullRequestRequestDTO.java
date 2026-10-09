package net.jqube.server.dtos.remediation;

public record CreatePullRequestRequestDTO(
        String customBranchName,
        String customCommitMessage,
        String customPrTitle,
        String customPrDescription
) {}

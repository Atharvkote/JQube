package net.jqube.server.dtos.remediation;

import lombok.Builder;

@Builder
public record PullRequestResponseDTO(
        String branchName,
        String commitSha,
        String pullRequestNumber,
        String pullRequestUrl,
        String status,
        String message
) {}

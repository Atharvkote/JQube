package net.jqube.server.queues.message;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.UUID;

@JsonIgnoreProperties(ignoreUnknown = true)
public record VerificationJobMessage(
        UUID candidateId,
        UUID revisionId,
        UUID qubeId,
        UUID jobId,
        String repoUrl,
        String baseCommitSha,
        String candidateSnapshotId,
        String filePath,
        String unifiedDiff,
        String expectedPatchHash,
        String targetRuleId
) {
}

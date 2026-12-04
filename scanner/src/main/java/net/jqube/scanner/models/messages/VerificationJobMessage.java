package net.jqube.scanner.models.messages;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.List;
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
        String targetRuleId,
        List<FilePatchItem> files,
        UUID campaignId
) {
}

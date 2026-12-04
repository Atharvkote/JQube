package net.jqube.server.services.remediation.utils;

import net.jqube.server.models.remediation.VerificationEvidence;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;

public final class EvidenceChecksumUtil {

    private EvidenceChecksumUtil() {}

    public static String computeChecksum(
            String candidateId,
            String baseCommitSha,
            String candidateSnapshotId,
            String patchHash,
            List<VerificationEvidence> evidenceList
    ) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            StringBuilder sb = new StringBuilder();
            sb.append(candidateId != null ? candidateId : "").append("|");
            sb.append(baseCommitSha != null ? baseCommitSha : "").append("|");
            sb.append(candidateSnapshotId != null ? candidateSnapshotId : "").append("|");
            sb.append(patchHash != null ? patchHash : "").append("\n");

            if (evidenceList != null) {
                evidenceList.stream()
                        .sorted(Comparator.comparing(e -> e.getCheckType() != null ? e.getCheckType().name() : ""))
                        .forEach(e -> {
                            sb.append(e.getCheckType() != null ? e.getCheckType().name() : "").append(";")
                                    .append(e.getStatus() != null ? e.getStatus().name() : "").append(";")
                                    .append(e.getToolName() != null ? e.getToolName() : "").append(";")
                                    .append(e.getExitCode() != null ? e.getExitCode() : "").append(";")
                                    .append(e.getResultSummaryJson() != null ? e.getResultSummaryJson() : "")
                                    .append("\n");
                        });
            }

            byte[] hash = digest.digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }

    public static String computePatchHash(String unifiedDiff) {
        if (unifiedDiff == null) {
            return "";
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            // Normalize CRLF to LF and trim trailing whitespace to ensure determinism across platforms
            String normalized = unifiedDiff.replace("\r\n", "\n").strip();
            byte[] hash = digest.digest(normalized.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }
}

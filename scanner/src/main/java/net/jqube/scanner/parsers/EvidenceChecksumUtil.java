package net.jqube.scanner.parsers;

import net.jqube.scanner.models.verification.VerificationEvidenceItem;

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
            List<VerificationEvidenceItem> evidenceList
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
                        .sorted(Comparator.comparing(e -> e.checkType() != null ? e.checkType().name() : ""))
                        .forEach(e -> {
                            sb.append(e.checkType() != null ? e.checkType().name() : "").append(";")
                                    .append(e.status() != null ? e.status().name() : "").append(";")
                                    .append(e.toolName() != null ? e.toolName() : "").append(";")
                                    .append(e.exitCode() != null ? e.exitCode() : "").append(";")
                                    .append(e.resultSummaryJson() != null ? e.resultSummaryJson() : "")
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
            String normalized = unifiedDiff.replace("\r\n", "\n").strip();
            byte[] hash = digest.digest(normalized.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }
}

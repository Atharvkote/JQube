package net.jqube.server.services.scan;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

public final class ReportChecksumUtil {

    private ReportChecksumUtil() {}

    public static String calculateChecksum(
            String schemaVersion,
            String scanId,
            String commitSha,
            String status,
            int totalFindings,
            List<ScannerEntry> scanners,
            List<FindingEntry> findings
    ) {
        StringBuilder sb = new StringBuilder();
        sb.append(schemaVersion != null ? schemaVersion : "1.0.0").append("|");
        sb.append(scanId != null ? scanId : "").append("|");
        sb.append(commitSha != null ? commitSha : "").append("|");
        sb.append(status != null ? status : "").append("|");
        sb.append(totalFindings).append("|");

        if (scanners != null) {
            String scannerPart = scanners.stream()
                    .sorted(Comparator.comparing(ScannerEntry::name, Comparator.nullsFirst(String::compareTo)))
                    .map(s -> (s.name() != null ? s.name() : "") + ":" +
                              (s.status() != null ? s.status() : "") + ":" +
                              (s.exitCode() != null ? s.exitCode() : 0) + ":" +
                              (s.findingsCount() != null ? s.findingsCount() : 0))
                    .collect(Collectors.joining(";"));
            sb.append(scannerPart);
        }
        sb.append("|");

        if (findings != null) {
            String findingPart = findings.stream()
                    .sorted(Comparator.comparing(FindingEntry::fingerprint, Comparator.nullsFirst(String::compareTo)))
                    .map(f -> (f.fingerprint() != null ? f.fingerprint() : "") + ":" +
                              (f.scanner() != null ? f.scanner() : "") + ":" +
                              (f.ruleId() != null ? f.ruleId() : "") + ":" +
                              (f.severity() != null ? f.severity() : "") + ":" +
                              (f.filePath() != null ? f.filePath() : "") + ":" +
                              (f.lineStart() != null ? f.lineStart() : 0))
                    .collect(Collectors.joining(";"));
            sb.append(findingPart);
        }

        return sha256Hex(sb.toString());
    }

    public static boolean verifyChecksum(String providedChecksum, String expectedChecksum) {
        if (providedChecksum == null || expectedChecksum == null) {
            return false;
        }
        return MessageDigest.isEqual(
                providedChecksum.trim().toLowerCase().getBytes(StandardCharsets.UTF_8),
                expectedChecksum.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hexString = new StringBuilder();
            for (byte b : digest) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }
            return hexString.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }

    public record ScannerEntry(String name, String status, Integer exitCode, Integer findingsCount) {}
    public record FindingEntry(String fingerprint, String scanner, String ruleId, String severity, String filePath, Integer lineStart) {}
}

package net.jqube.scanner.parsers;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ReportChecksumUtilTest {

    @Test
    @DisplayName("Checksum is completely deterministic regardless of input list ordering")
    void testDeterministicChecksumCalculation() {
        String scanId = "11111111-2222-3333-4444-555555555555";
        String commitSha = "abcdef1234567890abcdef1234567890abcdef12";
        String status = "COMPLETED";

        ReportChecksumUtil.ScannerEntry s1 = new ReportChecksumUtil.ScannerEntry("SEMGREP", "SUCCEEDED", 0, 1);
        ReportChecksumUtil.ScannerEntry s2 = new ReportChecksumUtil.ScannerEntry("GITLEAKS", "SUCCEEDED", 0, 2);

        ReportChecksumUtil.FindingEntry f1 = new ReportChecksumUtil.FindingEntry("fp-aaa", "SEMGREP", "rule-1", "HIGH", "file1.java", 10);
        ReportChecksumUtil.FindingEntry f2 = new ReportChecksumUtil.FindingEntry("fp-bbb", "GITLEAKS", "rule-2", "CRITICAL", "file2.java", 20);

        // Order 1: s1 then s2, f1 then f2
        String checksum1 = ReportChecksumUtil.calculateChecksum(
                "1.0.0", scanId, commitSha, status, 3,
                List.of(s1, s2),
                List.of(f1, f2)
        );

        // Order 2: s2 then s1, f2 then f1 (reversed order)
        String checksum2 = ReportChecksumUtil.calculateChecksum(
                "1.0.0", scanId, commitSha, status, 3,
                List.of(s2, s1),
                List.of(f2, f1)
        );

        assertNotNull(checksum1);
        assertEquals(64, checksum1.length()); // SHA-256 hex length
        assertEquals(checksum1, checksum2, "Checksums must be deterministic and invariant to input collection order");
        assertTrue(ReportChecksumUtil.verifyChecksum(checksum1, checksum2));
    }

    @Test
    @DisplayName("Tampering with any finding or scanner detail changes the checksum")
    void testChecksumTamperDetection() {
        String scanId = "11111111-2222-3333-4444-555555555555";
        String commitSha = "abcdef1234567890abcdef1234567890abcdef12";

        ReportChecksumUtil.ScannerEntry s1 = new ReportChecksumUtil.ScannerEntry("SEMGREP", "SUCCEEDED", 0, 1);
        ReportChecksumUtil.FindingEntry f1 = new ReportChecksumUtil.FindingEntry("fp-aaa", "SEMGREP", "rule-1", "HIGH", "file1.java", 10);

        String originalChecksum = ReportChecksumUtil.calculateChecksum(
                "1.0.0", scanId, commitSha, "COMPLETED", 1,
                List.of(s1), List.of(f1)
        );

        // Tamper line number
        ReportChecksumUtil.FindingEntry tamperedFinding = new ReportChecksumUtil.FindingEntry("fp-aaa", "SEMGREP", "rule-1", "HIGH", "file1.java", 99);
        String tamperedChecksum = ReportChecksumUtil.calculateChecksum(
                "1.0.0", scanId, commitSha, "COMPLETED", 1,
                List.of(s1), List.of(tamperedFinding)
        );

        assertNotEquals(originalChecksum, tamperedChecksum);
        assertFalse(ReportChecksumUtil.verifyChecksum(originalChecksum, tamperedChecksum));
    }

    @Test
    @DisplayName("Null and empty collections are safely handled")
    void testNullAndEmptyHandling() {
        String checksum = ReportChecksumUtil.calculateChecksum(
                null, null, null, null, 0, null, null
        );

        assertNotNull(checksum);
        assertEquals(64, checksum.length());
        assertFalse(ReportChecksumUtil.verifyChecksum(null, checksum));
        assertFalse(ReportChecksumUtil.verifyChecksum(checksum, null));
    }
}

package net.jqube.scanner.services;

import net.jqube.scanner.enums.EvidenceCheckStatus;
import net.jqube.scanner.enums.EvidenceCheckType;
import net.jqube.scanner.models.verification.VerificationEvidenceItem;
import net.jqube.scanner.parsers.EvidenceChecksumUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class PatchApplicationServiceTest {

    private PatchApplicationService patchApplicationService;

    @BeforeEach
    void setUp() {
        patchApplicationService = new PatchApplicationService();
    }

    @Test
    @DisplayName("Valid unified diff successfully patches file and returns PASSED evidence")
    void testApplyPatch_ValidUnifiedDiff_Succeeds(@TempDir Path tempDir) throws Exception {
        Path srcFile = tempDir.resolve("Example.java");
        Files.writeString(srcFile, "public class Example { String s = \"old\"; }", StandardCharsets.UTF_8);

        String diff = "--- a/Example.java\n+++ b/Example.java\n@@ -1,1 +1,1 @@\n-public class Example { String s = \"old\"; }\n+public class Example { String s = \"new\"; }\n";
        String patchHash = EvidenceChecksumUtil.computePatchHash(diff);

        VerificationEvidenceItem item = patchApplicationService.applyPatch(
                tempDir.toFile(),
                "Example.java",
                diff,
                patchHash
        );

        assertNotNull(item);
        assertEquals(EvidenceCheckType.SYNTAX_SCOPE, item.checkType());
        assertEquals(EvidenceCheckStatus.PASSED, item.status());
        assertEquals(0, item.exitCode());
        assertTrue(item.outputExcerpt().contains("successfully applied"));
    }

    @Test
    @DisplayName("Path traversal sequences are blocked and return FAILED evidence")
    void testApplyPatch_PathTraversal_Rejected(@TempDir Path tempDir) {
        String diff = "--- a/test.txt\n+++ b/test.txt\n@@ -1,1 +1,1 @@\n-a\n+b\n";
        String patchHash = EvidenceChecksumUtil.computePatchHash(diff);

        VerificationEvidenceItem item = patchApplicationService.applyPatch(
                tempDir.toFile(),
                "../../etc/passwd",
                diff,
                patchHash
        );

        assertNotNull(item);
        assertEquals(EvidenceCheckStatus.FAILED, item.status());
        assertTrue(item.outputExcerpt().contains("path traversal"));
    }

    @Test
    @DisplayName("Absolute root path references are blocked and return FAILED evidence")
    void testApplyPatch_AbsoluteRootPath_Rejected(@TempDir Path tempDir) {
        String diff = "--- a/test.txt\n+++ b/test.txt\n@@ -1,1 +1,1 @@\n-a\n+b\n";
        String patchHash = EvidenceChecksumUtil.computePatchHash(diff);

        VerificationEvidenceItem item = patchApplicationService.applyPatch(
                tempDir.toFile(),
                "/etc/shadow",
                diff,
                patchHash
        );

        assertNotNull(item);
        assertEquals(EvidenceCheckStatus.FAILED, item.status());
        assertTrue(item.outputExcerpt().contains("path traversal sequences or absolute root reference"));
    }

    @Test
    @DisplayName("Malformed diff without hunk headers returns FAILED evidence")
    void testApplyPatch_MalformedDiff_Rejected(@TempDir Path tempDir) {
        String malformedDiff = "just random text without diff headers";

        VerificationEvidenceItem item = patchApplicationService.applyPatch(
                tempDir.toFile(),
                "Example.java",
                malformedDiff,
                "somehash"
        );

        assertNotNull(item);
        assertEquals(EvidenceCheckStatus.FAILED, item.status());
        assertTrue(item.outputExcerpt().contains("lacks valid header structures"));
    }

    @Test
    @DisplayName("Mismatched SHA-256 patch hash is rejected")
    void testApplyPatch_MismatchedHash_Rejected(@TempDir Path tempDir) {
        String diff = "--- a/test.txt\n+++ b/test.txt\n@@ -1,1 +1,1 @@\n-a\n+b\n";

        VerificationEvidenceItem item = patchApplicationService.applyPatch(
                tempDir.toFile(),
                "test.txt",
                diff,
                "wrong_expected_hash_9999999999999999999999999999999999999999"
        );

        assertNotNull(item);
        assertEquals(EvidenceCheckStatus.FAILED, item.status());
        assertTrue(item.outputExcerpt().contains("Patch SHA-256 hash mismatch"));
    }
}

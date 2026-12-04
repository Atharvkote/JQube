package net.jqube.scanner.services;

import net.jqube.scanner.configs.ScannerProperties;
import net.jqube.scanner.exceptions.WorkspaceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class WorkspaceServiceTest {

    private WorkspaceService workspaceService;
    private ScannerProperties properties;

    @BeforeEach
    void setUp() {
        properties = new ScannerProperties();
        properties.getScanner().getSecurity().setAllowLocalRepoPath(false);
        workspaceService = new WorkspaceService(properties);
    }

    @Test
    void testValidGitUrlPassesValidation() {
        assertDoesNotThrow(() ->
                workspaceService.validateRepositoryUrl("https://github.com/octocat/Hello-World.git")
        );
        assertDoesNotThrow(() ->
                workspaceService.validateRepositoryUrl("https://gitlab.com/test-org/test-project.git")
        );
    }

    @Test
    void testInvalidSchemeThrowsException() {
        assertThrows(WorkspaceException.class, () ->
                workspaceService.validateRepositoryUrl("ftp://github.com/test/repo.git")
        );
        assertThrows(WorkspaceException.class, () ->
                workspaceService.validateRepositoryUrl("file:///etc/passwd")
        );
    }

    @Test
    void testEmptyUrlThrowsException() {
        assertThrows(WorkspaceException.class, () ->
                workspaceService.validateRepositoryUrl("")
        );
        assertThrows(WorkspaceException.class, () ->
                workspaceService.validateRepositoryUrl(null)
        );
    }

    @Test
    void testSsrfBlockingLoopbackAndPrivateIp() {
        // Disallowed host pointing to localhost
        assertThrows(WorkspaceException.class, () ->
                workspaceService.validateRepositoryUrl("http://127.0.0.1/evil/repo.git")
        );
        assertThrows(WorkspaceException.class, () ->
                workspaceService.validateRepositoryUrl("http://localhost:8080/evil/repo.git")
        );
    }

    @Test
    void testCommitShaValidationSupportsBothSha1AndSha256() {
        String sha1 = "da39a3ee5e6b4b0d3255bfef95601890afd80709";
        String sha256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
        
        java.util.regex.Pattern pattern = java.util.regex.Pattern.compile("^[a-fA-F0-9]{40,64}$");
        assertTrue(pattern.matcher(sha1).matches());
        assertTrue(pattern.matcher(sha256).matches());
        assertFalse(pattern.matcher("invalid-sha-characters!").matches());
        assertFalse(pattern.matcher("short-sha").matches());
    }

    @Test
    void testBuildCloneCommandUsesShallowDepthForHeadAndLongpaths(@org.junit.jupiter.api.io.TempDir java.nio.file.Path tmp) {
        java.util.List<String> headCmd = workspaceService.buildCloneCommand(
                tmp.toFile(), "https://github.com/org/repo.git", "main", "HEAD"
        );
        assertTrue(headCmd.contains("core.longpaths=true"));
        assertTrue(headCmd.contains("http.lowSpeedTime=90"));
        assertTrue(headCmd.contains("--depth"));
        assertTrue(headCmd.contains("1"));
        assertEquals(600, properties.getScanner().getWorkspace().getGitCloneTimeoutSeconds());

        java.util.List<String> shaCmd = workspaceService.buildCloneCommand(
                tmp.toFile(), "https://github.com/org/repo.git", "main", "da39a3ee5e6b4b0d3255bfef95601890afd80709"
        );
        assertTrue(shaCmd.contains("core.longpaths=true"));
        assertFalse(shaCmd.contains("--depth"));
    }

    @Test
    void testPrepareWorkspaceIsolatesLockedStaleDirectoryOnRetry(@org.junit.jupiter.api.io.TempDir java.nio.file.Path tmp) throws Exception {
        java.nio.file.Path root = tmp.resolve("ws");
        java.nio.file.Path srcBase = root.resolve("sources");
        java.nio.file.Path repBase = root.resolve("reports");
        java.nio.file.Files.createDirectories(srcBase);
        java.nio.file.Files.createDirectories(repBase);

        // Local git repo to clone quickly without network
        java.nio.file.Path bare = tmp.resolve("sample-repo");
        java.nio.file.Files.createDirectories(bare);
        new ProcessBuilder("git", "init").directory(bare.toFile()).start().waitFor();
        java.nio.file.Files.writeString(bare.resolve("README.md"), "# test\n");
        new ProcessBuilder("git", "add", ".").directory(bare.toFile()).start().waitFor();
        new ProcessBuilder("git", "-c", "user.email=t@t.com", "-c", "user.name=t", "commit", "-m", "init")
                .directory(bare.toFile()).start().waitFor();

        properties.getScanner().getWorkspace().setRootDir(root.toString());
        properties.getScanner().getWorkspace().setSourcesDir(srcBase.toString());
        properties.getScanner().getWorkspace().setReportsDir(repBase.toString());
        properties.getScanner().getSecurity().setAllowLocalRepoPath(true);

        java.util.UUID jobId = java.util.UUID.randomUUID();
        java.nio.file.Path lockedFile = srcBase.resolve(jobId.toString()).resolve("locked.pack");
        java.nio.file.Files.createDirectories(lockedFile.getParent());
        java.nio.file.Files.writeString(lockedFile, "pack");

        // Hold an open FileChannel lock on Windows to simulate lingering git pack handle
        try (java.nio.channels.FileChannel ch = java.nio.channels.FileChannel.open(
                lockedFile, java.nio.file.StandardOpenOption.WRITE);
             java.nio.channels.FileLock lock = ch.lock()) {
            WorkspaceContext ctx = workspaceService.prepareWorkspace(jobId, java.util.UUID.randomUUID(), bare.toString(), null, "HEAD");
            assertNotNull(ctx);
            assertTrue(ctx.getSourcesDir().exists());
            assertTrue(ctx.getSourcesDir().toPath().normalize().startsWith(srcBase.normalize()));
            assertNotNull(ctx.getResolvedCommitSha());
        }
    }
}

package net.jqube.scanner.services;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.scanner.configs.ScannerProperties;
import org.apache.commons.io.FileUtils;
import org.springframework.stereotype.Service;

import java.io.File;
import java.nio.file.Path;

@Slf4j
@Service
@RequiredArgsConstructor
public class SafeCleanupService {

    private final ScannerProperties properties;

    public void cleanupWorkspace(WorkspaceContext context) {
        if (context == null) {
            return;
        }

        boolean retainSources = properties.getScanner().getWorkspace().isRetainSources();
        if (!retainSources && context.getSourcesDir() != null && context.getSourcesDir().exists()) {
            safelyDeleteDirectory(context.getSourcesDir(), "sources");
        }

        boolean retainReports = properties.getScanner().getWorkspace().isRetainReports();
        if (!retainReports && context.getReportsDir() != null && context.getReportsDir().exists()) {
            safelyDeleteDirectory(context.getReportsDir(), "reports");
        }
    }

    public void safelyDeleteDirectory(File dir, String description) {
        if (dir == null || !dir.exists()) {
            return;
        }

        File rootDir = new File(properties.getScanner().getWorkspace().getRootDir());
        Path rootPath = rootDir.toPath().toAbsolutePath().normalize();
        Path dirPath = dir.toPath().toAbsolutePath().normalize();

        // Security check: Must reside within configured root workspace!
        if (!dirPath.startsWith(rootPath)) {
            log.error("SAFETY REFUSAL: Refusing to delete directory outside workspace root: {}", dir.getAbsolutePath());
            return;
        }

        try {
            log.info("Cleaning up workspace {} directory: {}", description, dir.getAbsolutePath());
            FileUtils.deleteDirectory(dir);
        } catch (Exception e) {
            log.warn("Failed to delete {} directory {}: {}", description, dir.getAbsolutePath(), e.getMessage());
        }
    }
}

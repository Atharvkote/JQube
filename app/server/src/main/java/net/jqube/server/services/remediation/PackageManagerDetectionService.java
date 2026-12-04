package net.jqube.server.services.remediation;

import lombok.Builder;
import lombok.Value;

import java.io.File;
import java.util.List;

public interface PackageManagerDetectionService {

    enum PackageManagerType {
        NPM,
        PNPM,
        YARN,
        UNKNOWN
    }

    enum DetectionStatus {
        RESOLVED,
        CONFLICT,
        NOT_FOUND
    }

    @Value
    @Builder
    class PackageManagerResult {
        DetectionStatus status;
        PackageManagerType packageManager;
        String manifestPath;
        String lockfilePath;
        List<String> conflictingLockfiles;
        String resolutionReason;
        List<String> regenerateCommand;
        List<String> frozenInstallCommand;
    }

    PackageManagerResult detect(File projectDir, String userPreference);

    PackageManagerResult detectFromWorkspace(String workspaceRoot, String targetFilePath, String userPreference);
}

package net.jqube.scanner.publishers;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class ScanProgressPublisher {

    private final ScanLogPublisher logPublisher;

    public void notifyAccepted(UUID qubeId, UUID jobId) {
        logPublisher.publishInfo(qubeId, jobId, "SCANNER", "SCAN_ACCEPTED", "Scanner accepted job " + jobId);
    }

    public void notifyWorkspaceReady(UUID qubeId, UUID jobId, String commitSha) {
        logPublisher.publishInfo(qubeId, jobId, "SCANNER", "WORKSPACE_READY", "Workspace checked out successfully at commit " + commitSha);
    }

    public void notifyToolStarted(UUID qubeId, UUID jobId, String toolName) {
        logPublisher.publishInfo(qubeId, jobId, toolName.toUpperCase(), "TOOL_STARTED", "Starting " + toolName + " scan container...");
    }

    public void notifyToolFinished(UUID qubeId, UUID jobId, String toolName, String status, int findingsCount, long durationMs) {
        logPublisher.publishInfo(qubeId, jobId, toolName.toUpperCase(), "TOOL_FINISHED",
                String.format("%s completed with status %s in %dms (%d findings detected)",
                        toolName, status, durationMs, findingsCount));
    }

    public void notifyToolFailed(UUID qubeId, UUID jobId, String toolName, String error) {
        logPublisher.publishError(qubeId, jobId, toolName.toUpperCase(), "TOOL_FAILED",
                toolName + " failed: " + error);
    }

    public void notifyScanCompleted(UUID qubeId, UUID jobId, int totalFindings, String status) {
        logPublisher.publishInfo(qubeId, jobId, "SCANNER", "SCAN_COMPLETED",
                String.format("[SUCCESS] Scan finished with status %s. Total normalized findings: %d", status, totalFindings));
    }

    public void notifyScanFailed(UUID qubeId, UUID jobId, String error) {
        logPublisher.publishError(qubeId, jobId, "SCANNER", "SCAN_FAILED",
                "[ERROR] Scan execution failed: " + error);
    }
}

package net.jqube.scanner.services;

import net.jqube.scanner.enums.ScanStatus;
import net.jqube.scanner.models.report.ScanClaimResult;
import net.jqube.scanner.models.report.ScanReport;

import java.util.UUID;

public interface ServerIngestionClient {

    void updateScanStatus(UUID scanId, ScanStatus status);

    ScanClaimResult claimJob(UUID scanId, String workerId, int leaseDurationSeconds);

    boolean sendHeartbeat(UUID scanId, String workerId, int extensionSeconds);

    boolean releaseJob(UUID scanId, String workerId, String reason);

    void sendReport(ScanReport report);

    void sendVerificationReport(net.jqube.scanner.models.verification.VerificationReport report);
}

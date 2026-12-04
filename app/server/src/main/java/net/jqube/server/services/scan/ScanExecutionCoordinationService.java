package net.jqube.server.services.scan;

import net.jqube.server.dtos.scans.*;

import java.util.UUID;

public interface ScanExecutionCoordinationService {

    ScanClaimResponseDTO claimJob(UUID scanId, ScanClaimRequestDTO request);

    ScanHeartbeatResponseDTO renewHeartbeat(UUID scanId, ScanHeartbeatRequestDTO request);

    ScanReleaseResponseDTO releaseClaim(UUID scanId, ScanReleaseRequestDTO request);
}

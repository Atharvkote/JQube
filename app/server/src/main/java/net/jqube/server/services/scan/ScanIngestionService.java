package net.jqube.server.services.scan;

import net.jqube.server.dtos.responses.ScanIngestionResponseDTO;
import net.jqube.server.dtos.scans.ScanReportDTO;
import net.jqube.server.enums.ScanStatus;

import java.util.UUID;

public interface ScanIngestionService {

    void updateScanStatus(UUID scanId, ScanStatus status);

    ScanIngestionResponseDTO ingestReport(UUID scanId, ScanReportDTO report);
}

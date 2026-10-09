package net.jqube.server.services.scan;

import net.jqube.server.dtos.requests.ScanRequestDTO;
import net.jqube.server.dtos.responses.*;

import java.util.List;
import java.util.UUID;

public interface ScanService {

    ScanJobResponseDTO startScan(UUID qubeId, ScanRequestDTO request);

    ScanJobResponseDTO getScanJob(UUID jobId);

    ScanDetailResponseDTO getScanJobDetail(UUID jobId);

    ScanDetailResponseDTO getLatestScanForQube(UUID qubeId);

    List<ScanSummaryResponseDTO> getAllScans();

    List<ScanSummaryResponseDTO> getQubeScans(UUID qubeId);

    List<ScanFindingResponseDTO> getAllFindings();

    List<ScanFindingResponseDTO> getQubeFindings(UUID qubeId);

    ScanFindingResponseDTO getFindingById(UUID findingId);

    List<ScanFindingResponseDTO> getScanFindings(UUID jobId);

    List<ScanToolRunResponseDTO> getScanToolRuns(UUID jobId);

    List<ScanLogResponseDTO> getScanLogs(UUID jobId);

    List<ScanLogResponseDTO> getQubeLogs(UUID qubeId);
}

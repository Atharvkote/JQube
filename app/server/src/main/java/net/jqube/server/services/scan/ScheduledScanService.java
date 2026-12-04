package net.jqube.server.services.scan;

import net.jqube.server.dtos.remediation.ScanScheduleDTO;
import net.jqube.server.dtos.remediation.ScanScheduleRequestDTO;
import net.jqube.server.dtos.responses.ScanJobResponseDTO;

import java.util.UUID;

public interface ScheduledScanService {

    ScanScheduleDTO getSchedule(UUID qubeId);

    ScanScheduleDTO updateSchedule(UUID qubeId, ScanScheduleRequestDTO request);

    ScanJobResponseDTO triggerScanNow(UUID qubeId);

    void executeScheduledScans();
}

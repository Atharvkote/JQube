package net.jqube.server.dtos.responses;

import net.jqube.server.enums.ScanStatus;
import net.jqube.server.enums.ScanType;
import net.jqube.server.enums.TriggerType;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ScanDetailResponseDTO(
        UUID jobId,
        UUID qubeId,
        Long repositoryId,
        String commitSha,
        ScanType scanType,
        TriggerType triggerType,
        ScanStatus status,
        Integer attempt,
        Integer criticalCount,
        Integer highCount,
        Integer mediumCount,
        Integer lowCount,
        Integer totalFindings,
        String resultLocation,
        Instant startedAt,
        Instant completedAt,
        String errorMessage,
        Instant createdAt,
        List<ScanToolRunResponseDTO> toolRuns,
        List<ScanFindingResponseDTO> findings
) {}

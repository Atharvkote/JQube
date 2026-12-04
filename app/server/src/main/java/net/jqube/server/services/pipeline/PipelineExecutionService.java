package net.jqube.server.services.pipeline;

import net.jqube.server.dtos.pipeline.PipelineExecutionDTO;
import net.jqube.server.dtos.pipeline.TriggerPipelineRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface PipelineExecutionService {

    PipelineExecutionDTO triggerExecution(UUID pipelineId, TriggerPipelineRequest request, String triggeredBy);

    PipelineExecutionDTO getExecution(UUID executionId);

    Page<PipelineExecutionDTO> getExecutionsByPipeline(UUID pipelineId, Pageable pageable);

    Page<PipelineExecutionDTO> getExecutionsByQube(UUID qubeId, Pageable pageable);

    PipelineExecutionDTO cancelExecution(UUID executionId, String username);

    void deleteExecution(UUID executionId);

    void runExecutionWorker(UUID executionId);

    void finalizeExecutionForScanJob(UUID scanJobId, String scanStatusStr, int critical, int high, int medium, int low);
}

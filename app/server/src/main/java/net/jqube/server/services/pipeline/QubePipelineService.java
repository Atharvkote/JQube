package net.jqube.server.services.pipeline;

import net.jqube.server.dtos.pipeline.CreatePipelineRequest;
import net.jqube.server.dtos.pipeline.QubePipelineDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface QubePipelineService {

    QubePipelineDTO createPipeline(CreatePipelineRequest request, String username);

    QubePipelineDTO updatePipeline(UUID pipelineId, CreatePipelineRequest request, String username);

    QubePipelineDTO getPipeline(UUID pipelineId);

    Page<QubePipelineDTO> getPipelinesByQube(UUID qubeId, Pageable pageable);

    Page<QubePipelineDTO> getAllPipelines(Pageable pageable);

    void deletePipeline(UUID pipelineId);

    void validateConfiguration(CreatePipelineRequest request);
}

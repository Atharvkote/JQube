package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.PipelineStage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PipelineStageRepository extends JpaRepository<PipelineStage, UUID> {
    List<PipelineStage> findByPipelineIdOrderByStageOrderAsc(UUID pipelineId);
    void deleteByPipelineId(UUID pipelineId);
}

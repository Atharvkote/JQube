package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.PipelineTrigger;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PipelineTriggerRepository extends JpaRepository<PipelineTrigger, UUID> {
    List<PipelineTrigger> findByPipelineId(UUID pipelineId);
    void deleteByPipelineId(UUID pipelineId);
}

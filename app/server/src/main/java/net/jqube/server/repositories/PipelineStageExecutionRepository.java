package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.PipelineStageExecution;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PipelineStageExecutionRepository extends JpaRepository<PipelineStageExecution, UUID> {
    List<PipelineStageExecution> findByExecutionIdOrderByStageOrderAsc(UUID executionId);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    void deleteByExecutionId(UUID executionId);
}

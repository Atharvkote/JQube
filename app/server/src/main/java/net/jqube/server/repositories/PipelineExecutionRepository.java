package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.PipelineExecution;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PipelineExecutionRepository extends JpaRepository<PipelineExecution, UUID> {
    Page<PipelineExecution> findByPipelineIdOrderByCreatedAtDesc(UUID pipelineId, Pageable pageable);
    Page<PipelineExecution> findByQubeIdOrderByCreatedAtDesc(UUID qubeId, Pageable pageable);
    List<PipelineExecution> findTop10ByPipelineIdOrderByExecutionNumberDesc(UUID pipelineId);

    @Query("SELECT COALESCE(MAX(e.executionNumber), 0) FROM PipelineExecution e WHERE e.pipeline.id = :pipelineId")
    Long findMaxExecutionNumberByPipelineId(@Param("pipelineId") UUID pipelineId);

    Optional<PipelineExecution> findByPipelineIdAndCommitSha(UUID pipelineId, String commitSha);

    @Query("SELECT e FROM PipelineExecution e WHERE e.summaryJson LIKE %:scanJobId%")
    List<PipelineExecution> findByScanJobIdInSummary(@Param("scanJobId") String scanJobId);

    List<PipelineExecution> findByQubeIdAndStatus(UUID qubeId, net.jqube.server.enums.PipelineStatus status);
}

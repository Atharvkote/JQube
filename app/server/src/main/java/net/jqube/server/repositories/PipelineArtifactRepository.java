package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.PipelineArtifact;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PipelineArtifactRepository extends JpaRepository<PipelineArtifact, UUID> {
    List<PipelineArtifact> findByExecutionId(UUID executionId);
}

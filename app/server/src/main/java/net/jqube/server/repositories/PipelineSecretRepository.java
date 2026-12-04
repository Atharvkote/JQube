package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.PipelineSecret;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PipelineSecretRepository extends JpaRepository<PipelineSecret, UUID> {
    List<PipelineSecret> findByPipelineId(UUID pipelineId);
    Optional<PipelineSecret> findByPipelineIdAndSecretKey(UUID pipelineId, String secretKey);
    void deleteByPipelineId(UUID pipelineId);
}

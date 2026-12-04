package net.jqube.server.repositories;

import net.jqube.server.models.pipeline.QubePipeline;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface QubePipelineRepository extends JpaRepository<QubePipeline, UUID> {
    List<QubePipeline> findByQubeId(UUID qubeId);
    Page<QubePipeline> findByQubeId(UUID qubeId, Pageable pageable);
    Optional<QubePipeline> findByQubeIdAndName(UUID qubeId, String name);
    List<QubePipeline> findByRepositoryFullNameAndIsActiveTrue(String repositoryFullName);
    boolean existsByQubeIdAndName(UUID qubeId, String name);
}

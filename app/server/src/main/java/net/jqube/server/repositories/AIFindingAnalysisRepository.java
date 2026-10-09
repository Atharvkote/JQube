package net.jqube.server.repositories;

import net.jqube.server.models.remediation.AIFindingAnalysis;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AIFindingAnalysisRepository extends JpaRepository<AIFindingAnalysis, UUID> {

    Optional<AIFindingAnalysis> findFirstByFindingIdOrderByCreatedAtDesc(UUID findingId);

    List<AIFindingAnalysis> findByScanJobIdOrderByCreatedAtDesc(UUID scanJobId);

    List<AIFindingAnalysis> findByQubeIdOrderByCreatedAtDesc(UUID qubeId);
}

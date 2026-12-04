package net.jqube.server.repositories;

import net.jqube.server.models.remediation.VerificationBaseline;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface VerificationBaselineRepository extends JpaRepository<VerificationBaseline, UUID> {
    List<VerificationBaseline> findByQubeId(UUID qubeId);
    Optional<VerificationBaseline> findFirstByQubeIdAndBranchOrderByCreatedAtDesc(UUID qubeId, String branch);
    Optional<VerificationBaseline> findFirstByQubeIdAndCommitSha(UUID qubeId, String commitSha);
}

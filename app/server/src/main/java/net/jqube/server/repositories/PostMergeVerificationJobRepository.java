package net.jqube.server.repositories;

import net.jqube.server.enums.PostMergeJobStatus;
import net.jqube.server.models.remediation.PostMergeVerificationJob;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PostMergeVerificationJobRepository extends JpaRepository<PostMergeVerificationJob, UUID> {

    Optional<PostMergeVerificationJob> findByCandidateIdAndMergeCommitSha(UUID candidateId, String mergeCommitSha);

    Optional<PostMergeVerificationJob> findByScanJobId(UUID scanJobId);

    List<PostMergeVerificationJob> findByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    List<PostMergeVerificationJob> findByQubeIdOrderByCreatedAtDesc(UUID qubeId);

    List<PostMergeVerificationJob> findByStatus(PostMergeJobStatus status);

    @Query("SELECT j FROM PostMergeVerificationJob j WHERE j.candidate.id = :candidateId ORDER BY j.createdAt DESC")
    List<PostMergeVerificationJob> findAllForCandidate(@Param("candidateId") UUID candidateId);
}

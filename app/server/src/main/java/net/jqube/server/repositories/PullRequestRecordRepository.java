package net.jqube.server.repositories;

import net.jqube.server.enums.PullRequestState;
import net.jqube.server.models.remediation.PullRequestRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PullRequestRecordRepository extends JpaRepository<PullRequestRecord, UUID> {

    Optional<PullRequestRecord> findByDeliveryId(UUID deliveryId);

    Optional<PullRequestRecord> findFirstByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    List<PullRequestRecord> findByCandidateIdOrderByCreatedAtDesc(UUID candidateId);

    Optional<PullRequestRecord> findByRepositoryOwnerAndRepositoryNameAndPullRequestNumber(
            String repositoryOwner, String repositoryName, Integer pullRequestNumber
    );

    List<PullRequestRecord> findByHeadSha(String headSha);

    List<PullRequestRecord> findByState(PullRequestState state);
}

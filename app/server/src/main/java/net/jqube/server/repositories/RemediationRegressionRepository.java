package net.jqube.server.repositories;

import net.jqube.server.models.remediation.RemediationRegression;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RemediationRegressionRepository extends JpaRepository<RemediationRegression, UUID> {

    List<RemediationRegression> findByCandidateId(UUID candidateId);

    List<RemediationRegression> findByPostMergeJobId(UUID postMergeJobId);

    long countByCandidateId(UUID candidateId);
}

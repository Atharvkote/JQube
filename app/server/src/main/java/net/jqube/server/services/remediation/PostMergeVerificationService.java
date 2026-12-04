package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.PostMergeVerificationJobDTO;
import net.jqube.server.dtos.remediation.RemediationRegressionDTO;
import net.jqube.server.models.remediation.PostMergeVerificationJob;
import net.jqube.server.models.remediation.PullRequestRecord;
import net.jqube.server.models.scans.ScanJob;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PostMergeVerificationService {

    PostMergeVerificationJob initiatePostMergeVerification(PullRequestRecord prRecord, String mergeCommitSha, String mergedBy);

    void evaluatePostMergeScan(ScanJob postMergeScanJob);

    Optional<PostMergeVerificationJobDTO> getJobForCandidate(UUID candidateId);

    List<RemediationRegressionDTO> getRegressionsForCandidate(UUID candidateId);
}

package net.jqube.server.services.remediation.impls;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.jqube.server.dtos.remediation.SecurityMetricsDTO;
import net.jqube.server.enums.FindingSeverity;
import net.jqube.server.enums.FindingStatus;
import net.jqube.server.enums.PostMergeOutcome;
import net.jqube.server.enums.RemediationStatus;
import net.jqube.server.exceptions.qube.QubeNotFoundException;
import net.jqube.server.models.qube.Qube;
import net.jqube.server.models.remediation.PostMergeVerificationJob;
import net.jqube.server.models.remediation.RemediationCandidate;
import net.jqube.server.repositories.*;
import net.jqube.server.services.remediation.RemediationMetricsService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class RemediationMetricsServiceImpl implements RemediationMetricsService {

    private final QubeRepository qubeRepository;
    private final ScanFindingRepository scanFindingRepository;
    private final RemediationCandidateRepository candidateRepository;
    private final PostMergeVerificationJobRepository postMergeJobRepository;
    private final RemediationRegressionRepository regressionRepository;

    @Override
    @Transactional(readOnly = true)
    public SecurityMetricsDTO getMetrics(UUID qubeId) {
        Qube qube = qubeRepository.findById(qubeId)
                .filter(q -> !q.getIsDeleted())
                .orElseThrow(() -> new QubeNotFoundException("Qube not found: " + qubeId));

        long totalFindings = scanFindingRepository.countByQubeId(qube.getId());
        long openFindings = scanFindingRepository.countByQubeIdAndStatus(qube.getId(), FindingStatus.OPEN);
        long resolvedFindings = scanFindingRepository.countByQubeIdAndStatus(qube.getId(), FindingStatus.RESOLVED);

        long criticalCount = scanFindingRepository.countByQubeIdAndSeverity(qube.getId(), FindingSeverity.CRITICAL);
        long highCount = scanFindingRepository.countByQubeIdAndSeverity(qube.getId(), FindingSeverity.HIGH);
        long mediumCount = scanFindingRepository.countByQubeIdAndSeverity(qube.getId(), FindingSeverity.MEDIUM);
        long lowCount = scanFindingRepository.countByQubeIdAndSeverity(qube.getId(), FindingSeverity.LOW);

        long totalRemediations = candidateRepository.countByQubeId(qube.getId());
        long verifiedResolutions = candidateRepository.countByQubeIdAndStatus(qube.getId(), RemediationStatus.RESOLVED);

        List<PostMergeVerificationJob> postMergeJobs = postMergeJobRepository.findByQubeIdOrderByCreatedAtDesc(qube.getId());

        long regressionsCount = 0;
        double totalRemediateHours = 0;
        int remediateHoursCount = 0;

        double totalVerifyHours = 0;
        int verifyHoursCount = 0;

        for (PostMergeVerificationJob job : postMergeJobs) {
            if (job.getOutcome() == PostMergeOutcome.REGRESSION_DETECTED) {
                regressionsCount += regressionRepository.findByPostMergeJobId(job.getId()).size();
            }

            if (job.getOutcome() == PostMergeOutcome.RESOLVED && job.getResolvedFinding() != null) {
                if (job.getResolvedFinding().getCreatedAt() != null && job.getUpdatedAt() != null) {
                    Duration d = Duration.between(job.getResolvedFinding().getCreatedAt(), job.getUpdatedAt());
                    totalRemediateHours += Math.max(0.1, d.toMinutes() / 60.0);
                    remediateHoursCount++;
                }

                if (job.getPrRecord() != null && job.getPrRecord().getMergedAt() != null && job.getUpdatedAt() != null) {
                    Duration vd = Duration.between(job.getPrRecord().getMergedAt(), job.getUpdatedAt());
                    totalVerifyHours += Math.max(0.01, vd.toSeconds() / 3600.0);
                    verifyHoursCount++;
                }
            }
        }

        double successRate = totalRemediations > 0
                ? Math.round(((double) verifiedResolutions / totalRemediations) * 1000.0) / 10.0
                : 0.0;

        Double meanTimeToRemediateHours = remediateHoursCount > 0
                ? Math.round((totalRemediateHours / remediateHoursCount) * 10.0) / 10.0
                : null;

        Double meanTimeToVerifyHours = verifyHoursCount > 0
                ? Math.round((totalVerifyHours / verifyHoursCount) * 100.0) / 100.0
                : null;

        return SecurityMetricsDTO.builder()
                .qubeId(qube.getId())
                .totalFindings(totalFindings)
                .openFindings(openFindings)
                .resolvedFindings(resolvedFindings)
                .criticalCount(criticalCount)
                .highCount(highCount)
                .mediumCount(mediumCount)
                .lowCount(lowCount)
                .totalRemediations(totalRemediations)
                .verifiedResolutions(verifiedResolutions)
                .regressionsCount(regressionsCount)
                .remediationSuccessRate(successRate)
                .meanTimeToRemediateHours(meanTimeToRemediateHours)
                .meanTimeToVerifyHours(meanTimeToVerifyHours)
                .build();
    }
}

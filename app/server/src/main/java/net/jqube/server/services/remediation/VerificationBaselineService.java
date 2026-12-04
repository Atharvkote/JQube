package net.jqube.server.services.remediation;

import net.jqube.server.dtos.remediation.BaselineComparisonResult;
import net.jqube.server.models.remediation.VerificationBaseline;
import net.jqube.server.models.scans.ScanFinding;

import java.util.List;
import java.util.UUID;

public interface VerificationBaselineService {
    VerificationBaseline captureBaseline(UUID qubeId, String branch, String commitSha, UUID scanJobId, List<ScanFinding> findings);
    BaselineComparisonResult compareWithBaseline(UUID qubeId, String branch, String currentCommitSha, List<ScanFinding> currentFindings);
}

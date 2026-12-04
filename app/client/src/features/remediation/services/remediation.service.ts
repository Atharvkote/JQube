import { api } from '@/core/api/api-client';
import { API_BASE_URL } from '@/app/config/environment';

export interface RemediationCandidate {
  id: string;
  scanJobId: string;
  qubeId: string;
  qubeName: string;
  findingId: string;
  findingTitle: string;
  findingSeverity: string;
  ruleId: string;
  cve?: string;
  baseCommitSha: string;
  status:
    | 'PENDING_ANALYSIS'
    | 'ANALYZING'
    | 'ANALYSIS_COMPLETED'
    | 'PATCH_GENERATION_PENDING'
    | 'PATCH_GENERATING'
    | 'PATCH_READY'
    | 'VERIFYING'
    | 'VERIFICATION_PASSED'
    | 'VERIFICATION_FAILED'
    | 'AWAITING_REVIEW'
    | 'APPROVED'
    | 'BRANCH_CREATED'
    | 'COMMIT_CREATED'
    | 'PR_CREATED'
    | 'PR_FAILED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'CI_PENDING'
    | 'CI_PASSED'
    | 'CI_FAILED'
    | 'MERGED_PENDING_VERIFICATION'
    | 'POST_MERGE_VERIFYING'
    | 'RESOLVED'
    | 'PR_CLOSED_UNMERGED'
    | 'UNRESOLVED_AFTER_MERGE'
    | 'REGRESSION_DETECTED'
    | 'POST_MERGE_VERIFICATION_FAILED'
    | 'REQUIRES_HUMAN_REVIEW';
  title: string;
  description: string;
  filePath: string;
  originalCode: string;
  patchedCode: string;
  unifiedDiff: string;
  rationale: string;
  patchHash: string;
  modelProvider: string;
  modelVersion: string;
  verificationStatus: 'NOT_RUN' | 'RUNNING' | 'PASSED' | 'FAILED' | 'TIMED_OUT' | 'BLOCKED';
  verificationEvidenceJson?: string;
  verificationLogs?: string;
  approved: boolean;
  approvedAt?: string;
  approvedBy?: string;
  rejectionReason?: string;
  branchName?: string;
  commitSha?: string;
  pullRequestNumber?: string;
  pullRequestUrl?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationCheck {
  name: string;
  status: 'PASSED' | 'FAILED' | 'SKIPPED' | 'BLOCKED';
  message: string;
}

export interface VerificationEvidence {
  id: string;
  verificationRunId: string;
  checkType: 'SYNTAX_SCOPE' | 'BUILD_VERIFICATION' | 'REGRESSION_TESTS' | 'SECURITY_RESCAN';
  status: 'PASSED' | 'FAILED' | 'BLOCKED' | 'TIMED_OUT' | 'NOT_CONFIGURED' | 'NOT_SUPPORTED' | 'EXECUTION_ERROR';
  toolName: string;
  toolVersion?: string;
  command?: string;
  exitCode?: number;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  resultSummaryJson?: string;
  outputExcerpt?: string;
  artifactReference?: string;
}

export interface RemediationRevision {
  id: string;
  candidateId: string;
  revisionNumber: number;
  scanJobId: string;
  findingId?: string;
  qubeId: string;
  baseCommitSha: string;
  candidateSnapshotId: string;
  filePath: string;
  patchHash: string;
  originalCode?: string;
  patchedCode?: string;
  unifiedDiff: string;
  rationale?: string;
  agentModel?: string;
  agentVersion?: string;
  createdAt: string;
  createdBy?: string;
}

export interface VerificationRun {
  id: string;
  candidateId: string;
  revisionId: string;
  revisionNumber: number;
  status: 'NOT_RUN' | 'RUNNING' | 'PASSED' | 'FAILED' | 'TIMED_OUT' | 'BLOCKED';
  policyDecision: 'ACCEPTED' | 'REJECTED' | 'REQUIRES_HUMAN_REVIEW' | 'BLOCKED';
  policyDecisionReason?: string;
  policyVersion: string;
  baseCommitSha: string;
  candidateSnapshotId: string;
  patchHash: string;
  evidenceChecksum?: string;
  verificationEngineVersion: string;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  failureReason?: string;
  evidenceList: VerificationEvidence[];
}

export interface VerificationResult {
  status: 'NOT_RUN' | 'RUNNING' | 'PASSED' | 'FAILED' | 'TIMED_OUT' | 'BLOCKED';
  passed: boolean;
  checks: VerificationCheck[];
  logs: string;
  evidenceJson?: string;
  verifiedAt?: string;
  verificationRunId?: string;
  revisionId?: string;
  revisionNumber?: number;
  policyDecision?: 'ACCEPTED' | 'REJECTED' | 'REQUIRES_HUMAN_REVIEW' | 'BLOCKED';
  policyDecisionReason?: string;
  patchHash?: string;
  evidenceChecksum?: string;
  evidenceList?: VerificationEvidence[];
}

export interface PullRequestResponse {
  remediationCandidateId: string;
  branchName: string;
  commitSha: string;
  pullRequestNumber: string;
  pullRequestUrl: string;
  createdAt: string;
}

export interface RemediationDelivery {
  id: string;
  candidateId: string;
  revisionId?: string;
  verificationRunId?: string;
  qubeId: string;
  repositoryOwner: string;
  repositoryName: string;
  baseBranch: string;
  baseCommitSha: string;
  branchName: string;
  commitSha?: string;
  patchHash: string;
  status: 'PENDING' | 'BRANCH_CREATED' | 'COMMITTED' | 'PR_OPENED' | 'FAILED' | 'REBASE_REQUIRED' | 'STALE' | 'SUPERSEDED';
  deliveryError?: string;
  deliveredByUserId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PullRequestRecord {
  id: string;
  deliveryId: string;
  candidateId: string;
  githubRepositoryId?: number;
  repositoryOwner: string;
  repositoryName: string;
  pullRequestNumber: number;
  pullRequestUrl: string;
  headSha: string;
  baseSha: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  ciStatus: 'PENDING' | 'SUCCESS' | 'FAILURE' | 'CANCELLED' | 'STALE' | 'UNKNOWN';
  ciSummary?: string;
  isStale: boolean;
  mergedAt?: string;
  closedAt?: string;
  mergeCommitSha?: string;
  mergedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PostMergeVerificationJob {
  id: string;
  candidateId: string;
  deliveryId: string;
  prRecordId: string;
  qubeId: string;
  scanJobId?: string;
  baselineScanId?: string;
  mergeCommitSha: string;
  baseCommitSha: string;
  status: 'PENDING' | 'SCAN_QUEUED' | 'SCAN_RUNNING' | 'EVALUATING' | 'COMPLETED' | 'FAILED';
  outcome?: 'RESOLVED' | 'UNRESOLVED' | 'REGRESSION_DETECTED' | 'VERIFICATION_FAILED' | 'INCONCLUSIVE';
  comparisonSummaryJson?: string;
  resolvedFindingId?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RemediationRegression {
  id: string;
  candidateId: string;
  postMergeJobId: string;
  findingId?: string;
  ruleId: string;
  filePath: string;
  severity: string;
  title: string;
  description?: string;
  mergeCommitSha: string;
  createdAt: string;
}

export interface SecurityMetrics {
  qubeId: string;
  totalFindings: number;
  openFindings: number;
  resolvedFindings: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  totalRemediations: number;
  verifiedResolutions: number;
  regressionsCount: number;
  remediationSuccessRate: number;
  meanTimeToRemediateHours?: number;
  meanTimeToVerifyHours?: number;
}

export interface ScanSchedule {
  id: string;
  qubeId: string;
  enabled: boolean;
  cronExpression: string;
  targetBranch: string;
  lastRunAt?: string;
  nextRunAt?: string;
  lastScanJobId?: string;
}

export interface RemediationAuditLog {
  id: string;
  candidateId: string;
  revisionId?: string;
  action: string;
  actorId?: string;
  actorUsername?: string;
  decision?: string;
  message: string;
  detailsJson?: string;
  createdAt: string;
}

export interface VulnerabilityIntelligence {
  cveId?: string;
  cweId?: string;
  cweName?: string;
  cvssVersion?: string;
  cvssScore?: number;
  cvssSeverity?: string;
  cvssVectorString?: string;
  knownExploitedVulnerability: boolean;
  cisaKevDateAdded?: string;
  epssScore?: number;
  affectedPackage?: string;
  affectedVersion?: string;
  fixedVersion?: string;
  advisoryUrl?: string;
  externalSource?: string;
  retrievedAt?: string;
}

export interface AIFindingAnalysis {
  id: string;
  findingId: string;
  qubeId: string;
  rootCause: string;
  vulnerabilityExplanation: string;
  attackScenario: string;
  technicalImpact: string;
  businessImpact: string;
  confidenceScore: number;
  recommendedFix: string;
  verificationPlan: string;
  contextualPriority: string;
  priorityReasoning: string;
  modelProvider: string;
  modelVersion: string;
  createdAt: string;
}

export interface SecurityReport {
  id: string;
  scanJobId: string;
  qubeId: string;
  qubeName: string;
  repositoryUrl: string;
  branch: string;
  commitSha: string;
  scanCompletedAt?: string;
  toolsRan: string[];
  overallRiskRating: string;
  totalFindings: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  infoCount: number;
  semgrepCount: number;
  gitleaksCount: number;
  trivyCount: number;
  confirmedVulnerabilitiesCount: number;
  potentialExploitableCount: number;
  availableFixesCount: number;
  generatedPatchesCount: number;
  verifiedPatchesCount: number;
  unresolvedCount: number;
  executiveSummary: string;
  reportGeneratedAt: string;
}

export const remediationService = {
  async generatePatch(
    findingId: string,
    instructionOverride?: string,
    modelProvider?: string
  ): Promise<RemediationCandidate> {
    const res = await api.post('/remediations/generate', {
      findingId,
      instructionOverride,
      modelProvider,
    });
    return res.data.data;
  },

  async createCampaign(payload: {
    qubeId: string;
    scanJobId?: string;
    findingIds: string[];
    campaignName?: string;
    instructionOverride?: string;
    modelProvider?: string;
  }): Promise<RemediationCandidate[]> {
    const res = await api.post('/remediations/campaigns', payload);
    return res.data.data || [];
  },

  async updateCandidateCode(
    id: string,
    payload: {
      patchedCode?: string;
      unifiedDiff?: string;
      rationale?: string;
    }
  ): Promise<RemediationCandidate> {
    const res = await api.put(`/remediations/${id}`, payload);
    return res.data.data;
  },

  async getCandidate(id: string): Promise<RemediationCandidate> {
    const res = await api.get(`/remediations/${id}`);
    return res.data.data;
  },

  async getCandidateDiff(id: string): Promise<{
    filePath: string;
    originalCode: string;
    patchedCode: string;
    unifiedDiff: string;
    patchHash: string;
  }> {
    const res = await api.get(`/remediations/${id}/diff`);
    return res.data.data;
  },

  async verifyCandidate(id: string): Promise<VerificationResult> {
    const res = await api.post(`/remediations/${id}/verify`);
    return res.data.data;
  },

  async getLatestVerification(candidateId: string): Promise<VerificationRun | null> {
    const res = await api.get(`/remediations/${candidateId}/verification`);
    return res.data.data || null;
  },

  async getRevisions(candidateId: string): Promise<RemediationRevision[]> {
    const res = await api.get(`/remediations/${candidateId}/revisions`);
    return res.data.data || [];
  },

  async reviewCandidate(
    candidateId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ): Promise<RemediationCandidate> {
    const res = await api.post(`/remediations/${candidateId}/review`, { decision, notes });
    return res.data.data;
  },

  async approveCandidate(id: string, notes?: string): Promise<RemediationCandidate> {
    const res = await api.post(`/remediations/${id}/approve`, { notes });
    return res.data.data;
  },

  async rejectCandidate(id: string, reason: string): Promise<RemediationCandidate> {
    const res = await api.post(`/remediations/${id}/reject`, { reason });
    return res.data.data;
  },

  async createPullRequest(
    id: string,
    payload?: {
      customBranchName?: string;
      customCommitMessage?: string;
      customPrTitle?: string;
      customPrDescription?: string;
    }
  ): Promise<PullRequestResponse> {
    const res = await api.post(`/remediations/${id}/pull-request`, payload || {});
    return res.data.data;
  },

  async getDelivery(candidateId: string): Promise<RemediationDelivery | null> {
    const res = await api.get(`/remediations/${candidateId}/delivery`);
    return res.data.data || null;
  },

  async getPullRequestRecord(candidateId: string): Promise<PullRequestRecord | null> {
    const res = await api.get(`/remediations/${candidateId}/pr-record`);
    return res.data.data || null;
  },

  async getAuditTrail(candidateId: string): Promise<RemediationAuditLog[]> {
    const res = await api.get(`/remediations/${candidateId}/audit-trail`);
    return res.data.data || [];
  },

  async closeRemediation(candidateId: string, reason?: string): Promise<void> {
    await api.post(`/remediations/${candidateId}/close`, { reason: reason || 'Closed by user' });
  },

  async getCandidateByFinding(findingId: string): Promise<RemediationCandidate | null> {
    const res = await api.get(`/remediations/by-finding/${findingId}`);
    return res.data.data || null;
  },

  async getCandidatesByScan(scanId: string): Promise<RemediationCandidate[]> {
    const res = await api.get(`/remediations/by-scan/${scanId}`);
    return res.data.data || [];
  },

  async getCandidatesByQube(qubeId: string): Promise<RemediationCandidate[]> {
    const res = await api.get(`/remediations/by-qube/${qubeId}`);
    return res.data.data || [];
  },

  async getRemediationHistory(): Promise<RemediationCandidate[]> {
    const res = await api.get('/remediations/history');
    return res.data.data || [];
  },

  async getPullRequests(): Promise<RemediationCandidate[]> {
    const res = await api.get('/remediations/pull-requests');
    return res.data.data || [];
  },

  async getSecurityReport(scanId: string): Promise<SecurityReport> {
    const res = await api.get(`/scans/${scanId}/report`);
    return res.data.data;
  },

  async getFindingIntelligence(
    scanId: string,
    findingId: string
  ): Promise<VulnerabilityIntelligence> {
    const res = await api.get(`/scans/${scanId}/findings/${findingId}/intelligence`);
    return res.data.data;
  },

  async analyzeFinding(scanId: string, findingId: string): Promise<AIFindingAnalysis> {
    const res = await api.post(`/scans/${scanId}/findings/${findingId}/analyze`);
    return res.data.data;
  },

  getHtmlReportUrl(scanId: string): string {
    return `${API_BASE_URL}/scans/${scanId}/report/html`;
  },

  getCsvReportUrl(scanId: string): string {
    return `${API_BASE_URL}/scans/${scanId}/report/csv`;
  },

  async getPostMergeJob(candidateId: string): Promise<PostMergeVerificationJob | null> {
    try {
      const res = await api.get(`/remediations/${candidateId}/post-merge`);
      return res.data.data || null;
    } catch {
      return null;
    }
  },

  async getRegressions(candidateId: string): Promise<RemediationRegression[]> {
    try {
      const res = await api.get(`/remediations/${candidateId}/regressions`);
      return res.data.data || [];
    } catch {
      return [];
    }
  },

  async getSecurityMetrics(qubeId: string): Promise<SecurityMetrics> {
    const res = await api.get(`/remediations/qubes/${qubeId}/metrics`);
    return res.data.data;
  },

  async getScanSchedule(qubeId: string): Promise<ScanSchedule> {
    const res = await api.get(`/remediations/qubes/${qubeId}/schedule`);
    return res.data.data;
  },

  async updateScanSchedule(
    qubeId: string,
    schedule: { enabled: boolean; cronExpression: string; targetBranch: string }
  ): Promise<ScanSchedule> {
    const res = await api.put(`/remediations/qubes/${qubeId}/schedule`, schedule);
    return res.data.data;
  },

  async triggerScheduledScanNow(qubeId: string): Promise<any> {
    const res = await api.post(`/remediations/qubes/${qubeId}/schedule/run-now`);
    return res.data.data;
  },

  async createRepositoryCampaign(request: {
    qubeId: string;
    findingIds: string[];
    campaignName?: string;
    targetBranch?: string;
    modelProvider?: string;
    instructionOverride?: string;
  }): Promise<any> {
    const res = await api.post('/campaigns', request);
    return res.data?.data;
  },

  async getCampaign(campaignId: string): Promise<any> {
    const res = await api.get(`/campaigns/${campaignId}`);
    return res.data?.data;
  },

  async getCampaignsByQube(qubeId: string): Promise<any[]> {
    const res = await api.get(`/campaigns/qube/${qubeId}`);
    return res.data?.data || [];
  },

  async getCampaignFindings(campaignId: string): Promise<any[]> {
    const res = await api.get(`/campaigns/${campaignId}/findings`);
    return res.data?.data || [];
  },

  async getCampaignChanges(campaignId: string): Promise<any[]> {
    const res = await api.get(`/campaigns/${campaignId}/changes`);
    return res.data?.data || [];
  },

  async getCampaignEvidence(campaignId: string): Promise<any[]> {
    const res = await api.get(`/campaigns/${campaignId}/verification`);
    return res.data?.data || [];
  },

  async verifyCampaign(campaignId: string): Promise<any> {
    const res = await api.post(`/campaigns/${campaignId}/verify`);
    return res.data?.data;
  },

  async approveCampaign(campaignId: string): Promise<any> {
    const res = await api.post(`/campaigns/${campaignId}/approve`);
    return res.data?.data;
  },

  async createCampaignPullRequest(campaignId: string): Promise<any> {
    const res = await api.post(`/campaigns/${campaignId}/pull-request`);
    return res.data?.data;
  },

  async getCampaignAnalysis(campaignId: string): Promise<any> {
    const res = await api.get(`/campaigns/${campaignId}/analysis`);
    return res.data?.data;
  },

  async getCampaignPlan(campaignId: string): Promise<any> {
    const res = await api.get(`/campaigns/${campaignId}/plan`);
    return res.data?.data;
  },

  async getRepositoryFingerprint(qubeId: string): Promise<any> {
    const res = await api.get(`/campaigns/qube/${qubeId}/fingerprint`);
    return res.data?.data;
  },

  // --- Phase 3: Security Verification, Governance & Evidence Gate ---
  async getSecurityPolicies(qubeId: string): Promise<any[]> {
    const res = await api.get(`/governance/policies/qube/${qubeId}`);
    return res.data?.data || [];
  },

  async getEffectivePolicy(qubeId: string): Promise<any> {
    const res = await api.get(`/governance/policies/qube/${qubeId}/effective`);
    return res.data?.data;
  },

  async createSecurityPolicy(policy: any): Promise<any> {
    const res = await api.post('/governance/policies', policy);
    return res.data?.data;
  },

  async updateSecurityPolicy(policyId: string, policy: any): Promise<any> {
    const res = await api.put(`/governance/policies/${policyId}`, policy);
    return res.data?.data;
  },

  async deleteSecurityPolicy(policyId: string): Promise<any> {
    const res = await api.delete(`/governance/policies/${policyId}`);
    return res.data?.data;
  },

  async getPolicyExceptions(qubeId: string): Promise<any[]> {
    const res = await api.get(`/governance/exceptions/qube/${qubeId}`);
    return res.data?.data || [];
  },

  async getFindingExceptions(findingId: string): Promise<any[]> {
    const res = await api.get(`/governance/exceptions/finding/${findingId}`);
    return res.data?.data || [];
  },

  async createPolicyException(payload: {
    qubeId: string;
    findingId: string;
    exceptionType: string;
    reason: string;
    justification?: string;
    expiresAt?: string;
  }): Promise<any> {
    const res = await api.post('/governance/exceptions', payload);
    return res.data?.data;
  },

  async revokePolicyException(exceptionId: string): Promise<any> {
    const res = await api.delete(`/governance/exceptions/${exceptionId}`);
    return res.data?.data;
  },

  async getBaselineComparison(qubeId: string, branch = 'main', commitSha = 'HEAD'): Promise<any> {
    const res = await api.get(`/governance/baseline/qube/${qubeId}/compare`, {
      params: { branch, commitSha },
    });
    return res.data?.data;
  },

  async getVerificationAuditLog(qubeId: string): Promise<any[]> {
    const res = await api.get(`/governance/audit/qube/${qubeId}`);
    return res.data?.data || [];
  },

  async getAIQuota(): Promise<any> {
    const res = await api.get('/remediations/ai-quota');
    return res.data?.data;
  },
};

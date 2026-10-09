import { api } from '@/api/axios';
import { API_BASE_URL } from '@/constants/api';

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
    | 'CANCELLED';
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
  status: 'PASSED' | 'FAILED' | 'SKIPPED';
  message: string;
}

export interface VerificationResult {
  status: 'NOT_RUN' | 'RUNNING' | 'PASSED' | 'FAILED' | 'TIMED_OUT' | 'BLOCKED';
  passed: boolean;
  checks: VerificationCheck[];
  logs: string;
  evidenceJson: string;
  verifiedAt: string;
}

export interface PullRequestResponse {
  remediationCandidateId: string;
  branchName: string;
  commitSha: string;
  pullRequestNumber: string;
  pullRequestUrl: string;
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
};

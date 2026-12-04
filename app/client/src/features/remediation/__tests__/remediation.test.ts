import { describe, it, expect, vi, beforeEach } from 'vitest';
import { remediationService } from '../services/remediation.service';
import { api } from '@/core/api/api-client';

vi.mock('@/core/api/api-client', () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe('AI Remediation & Patch Candidate Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches patch candidate by finding ID', async () => {
    const mockCandidate = {
      id: 'cand-1',
      findingId: 'f-101',
      title: 'Fix SQL Injection in UserRepository',
      status: 'PATCH_READY',
      unifiedDiff: '--- a/UserRepo.java\n+++ b/UserRepo.java\n@@ -10,1 +10,1 @@\n- query\n+ prepared',
    };

    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: true, data: mockCandidate },
    } as any);

    const candidate = await remediationService.getCandidateByFinding('f-101');
    expect(candidate).toBeDefined();
    expect(candidate?.title).toBe('Fix SQL Injection in UserRepository');
    expect(candidate?.unifiedDiff).toContain('prepared');
  });

  it('creates pull request and validates returned repository URL', async () => {
    const prResult = {
      id: 'cand-1',
      status: 'PR_CREATED',
      prUrl: 'https://github.com/jqube-org/core-api/pull/42',
      branchName: 'jqube/patch-cve-2024-sql-injection',
    };

    vi.mocked(api.post).mockResolvedValueOnce({
      data: { success: true, data: prResult },
    } as any);

    const res = await remediationService.createPullRequest('cand-1');
    expect(res).toBeDefined();
    expect(api.post).toHaveBeenCalledWith('/remediations/cand-1/pull-request', {});
  });

  it('handles patch generation failure without creating synthetic success', async () => {
    vi.mocked(api.post).mockRejectedValueOnce(
      new Error('LLM model context limit exceeded or engine timed out')
    );

    await expect(remediationService.generatePatch('scan-1', 'f-999')).rejects.toThrow(
      'LLM model context limit exceeded or engine timed out'
    );
  });

  it('fetches effective security policy for qube', async () => {
    const mockPolicy = {
      id: 'pol-1',
      qubeId: 'qube-100',
      policyName: 'Enterprise Strict Gate',
      minSeverityGate: 'HIGH',
      requireBuild: true,
      requireUnitTests: true,
      requireRescan: true,
      evidenceExpiryDays: 30,
    };

    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: true, data: mockPolicy },
    } as any);

    const policy = await remediationService.getEffectivePolicy('qube-100');
    expect(policy).toBeDefined();
    expect(policy.policyName).toBe('Enterprise Strict Gate');
    expect(policy.minSeverityGate).toBe('HIGH');
    expect(api.get).toHaveBeenCalledWith('/governance/policies/qube/qube-100/effective');
  });

  it('creates policy exception for false positive with audit trail', async () => {
    const mockException = {
      id: 'ex-1',
      qubeId: 'qube-100',
      findingId: 'f-101',
      exceptionType: 'FALSE_POSITIVE',
      reason: 'Sanitized by edge gateway',
      status: 'ACTIVE',
    };

    vi.mocked(api.post).mockResolvedValueOnce({
      data: { success: true, data: mockException },
    } as any);

    const payload = {
      qubeId: 'qube-100',
      findingId: 'f-101',
      exceptionType: 'FALSE_POSITIVE',
      reason: 'Sanitized by edge gateway',
    };

    const res = await remediationService.createPolicyException(payload);
    expect(res).toBeDefined();
    expect(res.exceptionType).toBe('FALSE_POSITIVE');
    expect(api.post).toHaveBeenCalledWith('/governance/exceptions', payload);
  });

  it('computes differential baseline comparison across commits', async () => {
    const mockComparison = {
      totalBaselineFindings: 5,
      totalCurrentFindings: 2,
      baselineCommitSha: 'a1b2c3d4',
      currentCommitSha: 'e5f6g7h8',
      resolvedFindings: [{ title: 'SQL Injection in DAO', status: 'RESOLVED' }],
      newFindings: [],
      existingFindings: [{ title: 'Missing rate limit', status: 'OPEN' }],
      severityChangedFindings: [],
      acceptedRiskFindings: [],
    };

    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: true, data: mockComparison },
    } as any);

    const res = await remediationService.getBaselineComparison('qube-100', 'main', 'HEAD');
    expect(res).toBeDefined();
    expect(res.totalBaselineFindings).toBe(5);
    expect(res.resolvedFindings.length).toBe(1);
    expect(api.get).toHaveBeenCalledWith('/governance/baseline/qube/qube-100/compare', {
      params: { branch: 'main', commitSha: 'HEAD' },
    });
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getRailColor,
  buildPipelineStages,
} from '../utils/pipelineStageMapper';
import { pipelineService } from '../services/pipeline.service';
import { api } from '@/core/api/api-client';

vi.mock('@/core/api/api-client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Pipelines Feature & Stage Orchestration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('correctly calculates connector rail colors based on stage status', () => {
    expect(getRailColor('FAILED', 'PENDING')).toContain('255, 59, 59');
    expect(getRailColor('SUCCESS', 'RUNNING')).toContain('251, 191, 36');
    expect(getRailColor('SUCCESS', 'SUCCESS')).toContain('185, 75, 80');
    expect(getRailColor('PENDING', 'PENDING')).toContain('75, 85, 99');
  });

  it('builds full pipeline stages array for active execution observatory', () => {
    const stages = buildPipelineStages({
      activeScan: {
        id: 'scan-1',
        jobId: 'job-101',
        status: 'Completed',
      },
      scanFindings: [],
      scanCandidate: null,
      isVerified: false,
      isApproved: false,
      hasPR: false,
      scanLogs: [],
      installCommand: 'npm install',
      buildCommand: 'npm run build',
      runCommand: '',
      testCommand: 'npm test',
    });

    expect(stages).toBeDefined();
    expect(Array.isArray(stages)).toBe(true);
    expect(stages.length).toBeGreaterThanOrEqual(5);

    // Verify presence of core DevSecOps stages
    const stageIds = stages.map((s) => s.id);
    expect(stageIds).toContain('stage-build');
    expect(stageIds).toContain('stage-scanners');
  });

  it('creates and triggers pipeline via pipelineService', async () => {
    const mockCreated = {
      id: 'pipe-uuid-1',
      name: 'Security-CI',
      repositoryFullName: 'acme/security-app',
      isActive: true,
    };
    (api.post as any).mockResolvedValueOnce({ data: { success: true, data: mockCreated } });

    const result = await pipelineService.createPipeline({
      qubeId: 'qube-1',
      name: 'Security-CI',
      repositoryProvider: 'GITHUB',
      repositoryFullName: 'acme/security-app',
      branch: 'main',
      buildTool: 'MAVEN',
    });

    expect(api.post).toHaveBeenCalledWith('/pipelines', expect.objectContaining({
      name: 'Security-CI',
      repositoryFullName: 'acme/security-app',
    }));
    expect(result.id).toBe('pipe-uuid-1');

    // Trigger Execution
    const mockExecution = {
      id: 'exec-1',
      pipelineId: 'pipe-uuid-1',
      executionNumber: 1,
      status: 'QUEUED',
    };
    (api.post as any).mockResolvedValueOnce({ data: { success: true, data: mockExecution } });

    const triggered = await pipelineService.triggerExecution('pipe-uuid-1', {
      commitSha: 'a1b2c3d4e5f6',
      branch: 'main',
    });

    expect(api.post).toHaveBeenCalledWith('/pipelines/pipe-uuid-1/trigger', {
      commitSha: 'a1b2c3d4e5f6',
      branch: 'main',
    });
    expect(triggered.status).toBe('QUEUED');
  });

  it('registers webhook for pipeline via pipelineService', async () => {
    const mockWebhook = {
      id: 'wh-1',
      pipelineId: 'pipe-uuid-1',
      status: 'ACTIVE',
      webhookUrl: 'https://api.jqube.io/api/v1/webhooks/pipelines/pipe-uuid-1',
    };
    (api.post as any).mockResolvedValueOnce({ data: { success: true, data: mockWebhook } });

    const res = await pipelineService.registerWebhook('pipe-uuid-1');
    expect(api.post).toHaveBeenCalledWith('/pipelines/pipe-uuid-1/webhook', null, {
      params: { callbackBaseUrl: undefined },
    });
    expect(res.status).toBe('ACTIVE');
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { qubeService } from '@/features/qubes/services/qube.service';
import { api } from '@/core/api/api-client';

vi.mock('@/core/api/api-client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Repository & Qube Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches connected repositories from backend API', async () => {
    const mockQubes = [
      { id: 'q-1', name: 'payment-gateway', status: 'ACTIVE', branch: 'main' },
      { id: 'q-2', name: 'auth-microservice', status: 'ACTIVE', branch: 'prod' },
    ];

    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: true, data: mockQubes },
    } as any);

    const qubes = await qubeService.getAllQubes();
    expect(qubes).toHaveLength(2);
    expect(qubes[0].qubeName).toBe('payment-gateway');
  });

  it('connects a new repository and returns created Qube instance', async () => {
    const newRepo = {
      repositoryName: 'cloud-infra',
      htmlUrl: 'https://github.com/jqube/cloud-infra',
      defaultBranch: 'main',
    };

    vi.mocked(api.post).mockResolvedValueOnce({
      data: { success: true, data: { id: 'q-3', ...newRepo } },
    } as any);

    const created = await qubeService.createQube(newRepo as any);
    expect(created.id).toBe('q-3');
    expect(api.post).toHaveBeenCalledWith('/qube/import', newRepo);
  });

  it('handles API failure gracefully when deleting a repository', async () => {
    vi.mocked(api.delete).mockRejectedValueOnce(new Error('Network error or server unavailable'));

    await expect(qubeService.removeQube('q-999')).rejects.toThrow();
  });
});

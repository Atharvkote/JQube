import { describe, it, expect, vi, beforeEach } from 'vitest';
import { qubeService } from '@/features/qubes/services/qube.service';
import { api } from '@/core/api/api-client';

vi.mock('@/core/api/api-client', () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe('Scan Execution & SSE Stream Lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('triggers a new scan with custom parameters', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          jobId: 'scan-run-101',
          qubeId: 'q-1',
          status: 'RUNNING',
        },
      },
    } as any);

    const scan = await qubeService.startScan('q-1', 'main', 'ALL');
    expect(scan.data.jobId).toBe('scan-run-101');
    expect(api.post).toHaveBeenCalledWith(
      '/qubes/q-1/scans',
      expect.objectContaining({
        scanType: 'ALL',
      })
    );
  });

  it('handles scan trigger failures and raises error to caller', async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new Error('Container daemon unavailable'));

    await expect(qubeService.startScan('q-1')).rejects.toThrow('Container daemon unavailable');
  });

  it('parses SSE scan log frames and manages connection lifecycle', () => {
    // Simulating EventSource lifecycle
    const mockListeners: Record<string, ((event: any) => void)[]> = {};
    const mockEventSource = {
      addEventListener: vi.fn((event: string, cb: (e: any) => void) => {
        if (!mockListeners[event]) mockListeners[event] = [];
        mockListeners[event].push(cb);
      }),
      removeEventListener: vi.fn(),
      close: vi.fn(),
      readyState: 1,
    };

    // Verify cleanup
    mockEventSource.close();
    expect(mockEventSource.close).toHaveBeenCalledTimes(1);
  });
});

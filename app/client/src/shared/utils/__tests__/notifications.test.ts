import { describe, it, expect, vi, beforeEach } from 'vitest';
import { notify, extractErrorMessage } from '../notifications';
import { toast } from 'sonner';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(),
    promise: vi.fn(),
    dismiss: vi.fn(),
  },
}));

describe('Centralized Notification API (notify)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('triggers notify.success with standard styling options', () => {
    notify.success('Scan Completed', { description: 'Found 0 vulnerabilities' });

    expect(toast.success).toHaveBeenCalledWith(
      'Scan Completed',
      expect.objectContaining({
        description: 'Found 0 vulnerabilities',
        duration: 3500,
      })
    );
  });

  it('triggers notify.error with higher duration and error description', () => {
    notify.error('Pipeline Failed', { description: 'Docker daemon timeout' });

    expect(toast.error).toHaveBeenCalledWith(
      'Pipeline Failed',
      expect.objectContaining({
        duration: 6000,
      })
    );
  });

  it('prevents toast stacking by passing stable unique IDs', () => {
    notify.success('Synchronized', { id: 'dashboard-sync' });
    expect(toast.success).toHaveBeenCalledWith(
      'Synchronized',
      expect.objectContaining({ id: 'dashboard-sync' })
    );
  });

  it('handles promise lifecycle transitions with notify.promise', async () => {
    const asyncTask = Promise.resolve({ count: 12 });

    notify.promise(asyncTask, {
      loading: 'Analyzing repository AST…',
      success: 'Analysis completed successfully',
      error: 'Analysis aborted',
    });

    expect(toast.promise).toHaveBeenCalledWith(
      asyncTask,
      expect.objectContaining({
        loading: 'Analyzing repository AST…',
      })
    );
  });

  it('dismisses active toasts via notify.dismiss()', () => {
    notify.dismiss('toast-123');
    expect(toast.dismiss).toHaveBeenCalledWith('toast-123');
  });

  it('extracts structured error messages from Axios and standard errors', () => {
    expect(extractErrorMessage(new Error('Connection lost'))).toBe('Connection lost');
    expect(extractErrorMessage({ response: { data: { message: 'Invalid credentials' } } })).toBe(
      'Invalid credentials'
    );
    expect(extractErrorMessage(null, 'Default fallback')).toBe('Default fallback');
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api, sanitizeData } from '../api-client';
import { AppApiError, extractUserSafeErrorMessage } from '../api-error';

describe('Core API Client & Security Interceptors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('redacts sensitive security tokens and passwords from logged telemetry', () => {
    const sensitivePayload = {
      username: 'lead-devsecops',
      password: 'SuperSecretPassword123!',
      token: 'jwt.bearer.secret-token',
      apiKey: 'sec_live_948291481924',
      scanTarget: 'https://github.com/org/repo',
    };

    const sanitized: any = sanitizeData(sensitivePayload);
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.token).toBe('[REDACTED]');
    expect(sanitized.apiKey).toBe('[REDACTED]');
    expect(sanitized.username).toBe('lead-devsecops');
    expect(sanitized.scanTarget).toBe('https://github.com/org/repo');
  });

  it('constructs structured AppApiError with correct status code and message', () => {
    const error = new AppApiError({
      userMessage: 'Resource not found',
      status: 404,
      code: 'NOT_FOUND',
    });
    expect(error.message).toBe('Resource not found');
    expect(error.status).toBe(404);
    expect(error.code).toBe('NOT_FOUND');
  });

  it('extracts safe user messages from unknown exceptions and axios responses', () => {
    const customErr = new AppApiError({ userMessage: 'Invalid scan ID provided' });
    expect(extractUserSafeErrorMessage(customErr)).toBe('Invalid scan ID provided');

    const axiosErr = {
      response: {
        data: { message: 'Qube repository already imported' },
      },
    };
    expect(extractUserSafeErrorMessage(axiosErr)).toBe('Qube repository already imported');
    expect(extractUserSafeErrorMessage(null, 'Fallback error')).toBe('Fallback error');
  });

  it('injects Bearer token into outgoing Axios request headers', async () => {
    localStorage.setItem('jqube_auth_token', 'enterprise-bearer-jwt');
    const mockConfig: any = { headers: {} };

    // Invoke request interceptor directly
    const interceptor = (api.interceptors.request as any).handlers[0].fulfilled;
    const resolvedConfig = interceptor(mockConfig);

    expect(resolvedConfig.headers.Authorization).toBe('Bearer enterprise-bearer-jwt');
  });
});

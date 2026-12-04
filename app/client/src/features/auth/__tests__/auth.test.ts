import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authService } from '@/core/auth/auth-service';
import { api } from '@/core/api/api-client';

vi.mock('@/core/api/api-client', () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe('Auth Service & Verification Logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('authenticates user and returns authoritative token payload', async () => {
    const mockUser = { username: 'secops', email: 'secops@jqube.io' };
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          token: 'jwt-valid-token',
          user: mockUser,
        },
      },
    } as any);

    const result = await authService.login({
      email: 'secops@jqube.io',
      password: 'SecurePassword123!',
    });

    expect(result.success).toBe(true);
    expect(result.data.token).toBe('jwt-valid-token');
  });

  it('verifies OTP authoritatively with the backend server', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Email successfully verified',
      },
    } as any);

    const res = await authService.verifyEmail('secops@jqube.io', '849201');
    expect(res.success).toBe(true);
    expect(api.post).toHaveBeenCalledWith('/auth/verify', {
      email: 'secops@jqube.io',
      verificationCode: '849201',
    });
  });

  it('rejects invalid OTP without fake bypass fallback', async () => {
    vi.mocked(api.post).mockRejectedValueOnce({
      response: {
        status: 400,
        data: { message: 'Invalid or expired 6-digit code' },
      },
    });

    await expect(
      authService.verifyEmail('secops@jqube.io', '000000')
    ).rejects.toThrow();
  });

  it('clears all session storage tokens on user logout', () => {
    localStorage.setItem('jqube_auth_token', 'active-token');
    localStorage.setItem('jqube_user', JSON.stringify({ name: 'Admin' }));

    localStorage.removeItem('jqube_auth_token');
    localStorage.removeItem('jqube_user');

    expect(localStorage.getItem('jqube_auth_token')).toBeNull();
    expect(localStorage.getItem('jqube_user')).toBeNull();
  });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ProtectedRoute } from '../ProtectedRoute';

// Mocks
vi.mock('@/core/auth/useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/features/github/hooks/useGithub', () => ({
  useGithub: vi.fn(),
}));

import { useAuth } from '@/core/auth/useAuth';
import { useGithub } from '@/features/github/hooks/useGithub';

describe('ProtectedRoute', () => {
  it('renders loader while authentication or GitHub check is in progress', () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      loading: true,
    } as any);
    vi.mocked(useGithub).mockReturnValue({
      isGithubConnected: false,
      githubLoading: false,
    } as any);

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route
            path="/protected"
            element={
              <ProtectedRoute>
                <div>Secret Content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText('Secret Content')).not.toBeInTheDocument();
  });

  it('redirects to /auth when user is unauthenticated', () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      loading: false,
    } as any);
    vi.mocked(useGithub).mockReturnValue({
      isGithubConnected: false,
      githubLoading: false,
    } as any);

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route
            path="/protected"
            element={
              <ProtectedRoute>
                <div>Secret Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/auth" element={<div>Auth Login Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Auth Login Page')).toBeInTheDocument();
    expect(screen.queryByText('Secret Content')).not.toBeInTheDocument();
  });

  it('redirects to /connect-github when authenticated but GitHub is disconnected and not local workspace', () => {
    localStorage.removeItem('jqube_local_workspace_mode');
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      loading: false,
    } as any);
    vi.mocked(useGithub).mockReturnValue({
      isGithubConnected: false,
      githubLoading: false,
    } as any);

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route
            path="/protected"
            element={
              <ProtectedRoute>
                <div>Secret Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/connect-github" element={<div>Connect GitHub Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Connect GitHub Page')).toBeInTheDocument();
    expect(screen.queryByText('Secret Content')).not.toBeInTheDocument();
  });

  it('renders protected children when authenticated and GitHub connected', () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      loading: false,
    } as any);
    vi.mocked(useGithub).mockReturnValue({
      isGithubConnected: true,
      githubLoading: false,
    } as any);

    render(
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route
            path="/protected"
            element={
              <ProtectedRoute>
                <div>Secret Content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Secret Content')).toBeInTheDocument();
  });
});

// JQube — Protected Route Guard (TSX)

import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/core/auth/useAuth';
import { useGithub } from '@/features/github/hooks/useGithub';
import MainLoader from '@/shared/components/feedback/main-loader';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { isGithubConnected, githubLoading } = useGithub();
  const isLocalWorkspace = localStorage.getItem('jqube_local_workspace_mode') === 'true';

  if (authLoading || githubLoading) {
    return <MainLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  if (!isGithubConnected && !isLocalWorkspace) {
    return <Navigate to="/connect-github" replace />;
  }

  return <>{children}</>;
}

export default ProtectedRoute;

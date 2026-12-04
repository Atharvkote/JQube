// JQube — Master Application Providers Aggregator (TSX)

import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/core/api/query-client';
import { AuthProvider } from '@/core/auth/auth-context';
import { GithubProvider } from '@/features/github/context/github-context';
import { ThemeProvider } from '@/contexts/theme-context';
import { UserPreferencesProvider } from '@/features/settings/context/user-preferences-context';
import { RepositoryProvider } from '@/features/repositories/context/repository-context';
import { ScanProvider } from '@/features/scans/context/scan-context';
import { NotificationProvider } from '@/features/notifications/context/notification-context';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <GithubProvider>
          <ThemeProvider>
            <UserPreferencesProvider>
              <RepositoryProvider>
                <ScanProvider>
                  <NotificationProvider>{children}</NotificationProvider>
                </ScanProvider>
              </RepositoryProvider>
            </UserPreferencesProvider>
          </ThemeProvider>
        </GithubProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default AppProviders;

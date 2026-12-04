// JQube — Centralized TanStack Query Client Configuration (TS)
// Establishes standardized caching, garbage collection, and retry policies.

import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2, // 2 minutes sensible default stale time
      gcTime: 1000 * 60 * 10, // 10 minutes cache garbage collection time
      retry: (failureCount, error: any) => {
        // Never retry on 401, 403, or 404 client errors
        const status = error?.response?.status || error?.status;
        if (status && [401, 403, 404].includes(status)) {
          return false;
        }
        return failureCount < 2;
      },
      refetchOnWindowFocus: false, // Prevent aggressive refetching while user is working in editors/terminals
    },
    mutations: {
      retry: false, // Never auto-repeat mutation actions (scans, remediations, PRs)
    },
  },
});

export default queryClient;

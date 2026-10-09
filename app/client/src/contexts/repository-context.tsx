import React, { createContext, useState, useCallback, useMemo, useEffect } from 'react';
import type { Repository, GitRepository, PullRequest, WebhookLog, RepoStatus } from '@/types';
import {
  MOCK_GIT_REPOSITORIES,
  MOCK_PULL_REQUESTS,
  MOCK_WEBHOOK_LOGS,
} from '@/constants/mock-data';
import { qubeService } from '@/services/qube-service';

// repository context value interface
export interface RepositoryContextValue {
  repositories: Repository[];
  gitRepositories: GitRepository[];
  pullRequests: PullRequest[];
  webhookLogs: WebhookLog[];
  loading: boolean;
  triggerScan: (repoId: string) => Promise<void>;
  connectGitRepo: (repo: GitRepository) => void;
  disconnectGitRepo: (id: string) => void;
  refreshRepositories: () => Promise<void>;
}

// create repository context
export const RepositoryContext = createContext<RepositoryContextValue | undefined>(undefined);

// provider component
export function RepositoryProvider({ children }: { children: React.ReactNode }) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [gitRepositories, setGitRepositories] = useState<GitRepository[]>(MOCK_GIT_REPOSITORIES);
  const [pullRequests] = useState<PullRequest[]>(MOCK_PULL_REQUESTS);
  const [webhookLogs] = useState<WebhookLog[]>(MOCK_WEBHOOK_LOGS);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchRepositories = useCallback(async () => {
    try {
      setLoading(true);
      const [qubes, scans] = await Promise.all([
        qubeService.getAllQubes().catch(() => []),
        qubeService.getAllScans().catch(() => [])
      ]);

      // Map scans by qubeId (first scan is the latest since ordered by createdAt DESC)
      const latestScansByQube = new Map<string, any>();
      for (const scan of scans) {
        if (scan.qubeId && !latestScansByQube.has(scan.qubeId)) {
          latestScansByQube.set(scan.qubeId, scan);
        }
      }

      const mappedRepos: Repository[] = qubes.map((q) => {
        const latestScan = latestScansByQube.get(q.id);
        const critical = latestScan?.criticalCount ?? 0;
        const high = latestScan?.highCount ?? 0;
        const medium = latestScan?.mediumCount ?? 0;
        const low = latestScan?.lowCount ?? 0;

        let status: RepoStatus = 'Active';
        if (latestScan?.status === 'QUEUED' || latestScan?.status === 'RUNNING') {
          status = 'Scanning';
        } else if (critical > 0) {
          status = 'Critical';
        } else if (latestScan?.status === 'COMPLETED') {
          status = 'Safe';
        } else if (q.status === 'Inactive') {
          status = 'Inactive';
        }

        return {
          id: q.id,
          name: q.qubeName || q.repoName || 'Unknown Repo',
          url: q.githubUrl || `https://github.com/${q.fullName}`,
          branch: q.defaultBranch || 'main',
          language: q.language || 'TypeScript',
          status,
          vulnerabilities: {
            critical,
            high,
            medium,
            low,
          },
        };
      });

      setRepositories(mappedRepos);
    } catch (err) {
      console.error('Failed to fetch repositories:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRepositories();
  }, [fetchRepositories]);

  // trigger security scan on repository
  const triggerScan = useCallback(async (repoId: string) => {
    setRepositories((prev) =>
      prev.map((repo) =>
        repo.id === repoId ? { ...repo, status: 'Scanning' as const } : repo
      )
    );
    try {
      await qubeService.startScan(repoId, 'HEAD', 'ALL');
      // Refetch repositories after starting scan
      setTimeout(() => {
        fetchRepositories();
      }, 1500);
    } catch (e) {
      console.error('Failed to trigger scan:', e);
      fetchRepositories();
    }
  }, [fetchRepositories]);

  // connect new git provider integration
  const connectGitRepo = useCallback((repo: GitRepository) => {
    setGitRepositories((prev) => [...prev, repo]);
  }, []);

  // disconnect git provider integration
  const disconnectGitRepo = useCallback((id: string) => {
    setGitRepositories((prev) => prev.filter((r) => r.id !== id));
  }, []);

  // memoized context values
  const value = useMemo<RepositoryContextValue>(
    () => ({
      repositories,
      gitRepositories,
      pullRequests,
      webhookLogs,
      loading,
      triggerScan,
      connectGitRepo,
      disconnectGitRepo,
      refreshRepositories: fetchRepositories,
    }),
    [repositories, gitRepositories, pullRequests, webhookLogs, loading, triggerScan, connectGitRepo, disconnectGitRepo, fetchRepositories]
  );

  return <RepositoryContext.Provider value={value}>{children}</RepositoryContext.Provider>;
}

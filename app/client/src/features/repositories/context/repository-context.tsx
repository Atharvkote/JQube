import React, { createContext, useState, useCallback, useMemo, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/useAuth';
import type { Repository, GitRepository, PullRequest, WebhookLog, RepoStatus } from '@/types';
import { qubeService } from '@/features/qubes/services/qube.service';
import { remediationService } from '@/features/remediation/services/remediation.service';
import { queryKeys } from '@/shared/constants/query-keys';
import { api } from '@/core/api/api-client';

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
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [gitRepositories, setGitRepositories] = useState<GitRepository[]>([]);
  const [pullRequests, setPullRequests] = useState<PullRequest[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<WebhookLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchRepositories = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [qubes, scans, ghData, prCandidates] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: queryKeys.qubes.list(),
          queryFn: () => qubeService.getAllQubes(),
          staleTime: 1000 * 60 * 2,
        }).catch(() => []),
        queryClient.fetchQuery({
          queryKey: [...queryKeys.scans.list(), 'raw'],
          queryFn: () => qubeService.getAllScans(),
          staleTime: 1000 * 60 * 1,
        }).catch(() => []),
        queryClient.fetchQuery({
          queryKey: queryKeys.github.repos(),
          queryFn: () => qubeService.getGithubRepositories(),
          staleTime: 1000 * 60 * 2,
        }).catch(() => ({ repos: [] })),
        queryClient.fetchQuery({
          queryKey: queryKeys.remediation.pullRequests(),
          queryFn: () => remediationService.getPullRequests(),
          staleTime: 1000 * 60 * 2,
        }).catch(() => []),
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

      // Map connected GitHub repositories
      if (ghData && Array.isArray(ghData.repos)) {
        const mappedGitRepos: GitRepository[] = ghData.repos.map((r: any) => ({
          id: String(r.id),
          provider: 'github',
          owner: r.owner || r.owner?.login || '',
          repo: r.name,
          branch: r.default_branch || 'main',
          webhookStatus: 'Active',
        }));
        setGitRepositories(mappedGitRepos);
      } else {
        setGitRepositories([]);
      }

      // Map real Pull Requests
      if (Array.isArray(prCandidates) && prCandidates.length > 0) {
        const mappedPRs: PullRequest[] = prCandidates.map((c: any) => ({
          id: c.id,
          number: c.pullRequestNumber || '#PR',
          repository: c.qubeName || 'Repository',
          title: c.title || 'Security Remediation Patch',
          branch: c.branchName || 'remediation/patch',
          status: (c.status === 'MERGED_PENDING_VERIFICATION' || c.status === 'RESOLVED') ? 'Merged' : 'Open',
          createdDate: c.createdAt || new Date().toISOString(),
          prUrl: c.pullRequestUrl || '',
        }));
        setPullRequests(mappedPRs);
      } else {
        setPullRequests([]);
      }

      // Fetch Webhook logs if endpoint exists
      try {
        const webhookRes = await api.get('/github/webhooks/logs');
        if (Array.isArray(webhookRes.data?.data)) {
          setWebhookLogs(webhookRes.data.data);
        } else {
          setWebhookLogs([]);
        }
      } catch {
        setWebhookLogs([]);
      }
    } catch (err) {
      console.error('Failed to fetch repositories:', err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, queryClient]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchRepositories();
    } else {
      setRepositories([]);
      setGitRepositories([]);
      setPullRequests([]);
      setWebhookLogs([]);
      setLoading(false);
    }
  }, [isAuthenticated, fetchRepositories]);

  // trigger security scan on repository
  const triggerScan = useCallback(async (repoId: string) => {
    setRepositories((prev) =>
      prev.map((repo) =>
        repo.id === repoId ? { ...repo, status: 'Scanning' as const } : repo
      )
    );
    try {
      await qubeService.startScan(repoId, 'HEAD', 'ALL');
      queryClient.invalidateQueries({ queryKey: queryKeys.scans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.qubes.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      setTimeout(() => {
        fetchRepositories();
      }, 1500);
    } catch (e) {
      console.error('Failed to trigger scan:', e);
      fetchRepositories();
    }
  }, [fetchRepositories, queryClient]);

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

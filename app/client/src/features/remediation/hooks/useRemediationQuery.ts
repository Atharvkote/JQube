// JQube — Remediation Feature Query Hooks (TS)
// Standardized server-state management for R-Agent AST fixes, PR tracking, and verification gates.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { remediationService } from '@/features/remediation/services/remediation.service';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from 'sonner';
import type { RemediationCandidate } from '@/features/remediation/services/remediation.service';

/**
 * Fetch all AI remediation candidate history.
 */
export function useRemediationHistoryQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.remediation.history(),
    queryFn: () => remediationService.getRemediationHistory(),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 2,
  });
}

/**
 * Fetch remediation candidates filtered by Qube repository.
 */
export function useRemediationCandidatesQuery(qubeId?: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.remediation.candidates(qubeId),
    queryFn: async (): Promise<RemediationCandidate[]> => {
      if (qubeId) {
        return remediationService.getCandidatesByQube(qubeId);
      }
      return remediationService.getRemediationHistory();
    },
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 2,
  });
}

/**
 * Fetch pull requests created by JQube autonomous engine.
 */
export function usePullRequestsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.remediation.pullRequests(),
    queryFn: () => remediationService.getPullRequests(),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 2,
  });
}

/**
 * Fetch remediation candidate details by finding ID.
 */
export function useCandidateByFindingQuery(findingId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.remediation.all, 'by-finding', findingId] as const,
    queryFn: () => remediationService.getCandidateByFinding(findingId),
    enabled: !!findingId && (options?.enabled ?? true),
    staleTime: 1000 * 60 * 5,
  });
}

/**
 * Mutation hook to create an authoritative GitHub pull request for an AI fix.
 */
export function useCreatePullRequestMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ vulnerabilityId }: { vulnerabilityId: string; branchName?: string }) => {
      const res = await remediationService.createPullRequest(vulnerabilityId);
      if (!res || !res.pullRequestUrl) {
        throw new Error(`Backend did not return a valid Pull Request URL for vulnerability ${vulnerabilityId}.`);
      }
      return {
        pullRequestUrl: res.pullRequestUrl,
        branch: res.branchName || `remediation/${vulnerabilityId}`,
      };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.remediation.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      toast.success('Pull request dispatched to GitHub', {
        description: data.pullRequestUrl ? `Created at ${data.pullRequestUrl}` : undefined,
      });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Failed to dispatch GitHub pull request';
      toast.error(msg);
    },
  });
}

/**
 * Mutation hook to generate an AI remediation patch.
 */
export function useGeneratePatchMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      findingId,
      userGuidance,
      modelProvider = 'gemini',
    }: {
      findingId: string;
      userGuidance?: string;
      modelProvider?: string;
    }) => {
      return remediationService.generatePatch(findingId, userGuidance, modelProvider);
    },
    onSuccess: (candidate) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.remediation.all });
      queryClient.invalidateQueries({ queryKey: [...queryKeys.remediation.all, 'by-finding', candidate.findingId] });
      toast.success('Remediation patch synthesized successfully');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Failed to generate remediation patch';
      toast.error(msg);
    },
  });
}

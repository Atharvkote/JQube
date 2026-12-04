// JQube — Scans Feature Query Hooks (TS)
// Standardized server-state management for scan jobs, historical runs, and live executions.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { qubeService, mapScanSummaryToScanHistoryItem } from '@/features/qubes/services/qube.service';
import { queryKeys } from '@/shared/constants/query-keys';
import { toast } from 'sonner';
import type { ScanHistoryItem } from '@/types';

/**
 * Fetch all historical security scans across all user Qubes.
 */
export function useScansQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.scans.list(),
    queryFn: async () => {
      const rawScans = await qubeService.getAllScans();
      return rawScans.map(mapScanSummaryToScanHistoryItem);
    },
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 1, // 1 minute
  });
}

/**
 * Fetch raw scans data without mapping (for telemetry / dashboard aggregations).
 */
export function useRawScansQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.scans.list(), 'raw'] as const,
    queryFn: () => qubeService.getAllScans(),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 1,
  });
}

/**
 * Fetch scan history for a specific Qube repository.
 */
export function useQubeScansQuery(qubeId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.scans.byQube(qubeId),
    queryFn: async () => {
      const rawScans = await qubeService.getQubeScans(qubeId);
      return rawScans.map(mapScanSummaryToScanHistoryItem);
    },
    enabled: !!qubeId && (options?.enabled ?? true),
    staleTime: 1000 * 60 * 1,
  });
}

/**
 * Fetch scan detail by job ID.
 */
export function useScanDetailQuery(jobId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.scans.detail(jobId),
    queryFn: () => qubeService.getScanDetail(jobId),
    enabled: !!jobId && (options?.enabled ?? true),
    staleTime: 1000 * 60 * 5,
  });
}

/**
 * Fetch execution logs for a scan job.
 */
export function useScanLogsQuery(
  jobId: string,
  scanner?: string,
  options?: { enabled?: boolean; refetchInterval?: number | false }
) {
  return useQuery({
    queryKey: [...queryKeys.scans.logs(jobId), scanner || 'all'] as const,
    queryFn: () => qubeService.getScanLogs(jobId, scanner),
    enabled: !!jobId && (options?.enabled ?? true),
    refetchInterval: options?.refetchInterval ?? false,
    staleTime: 1000 * 30, // 30 seconds
  });
}

/**
 * Mutation hook to initiate a new security scan job for a Qube.
 */
export function useTriggerScanMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      qubeId,
      commitSha = 'HEAD',
      scanType = 'ALL',
      installCommand,
      buildCommand,
      runCommand,
      testCommand,
    }: {
      qubeId: string;
      commitSha?: string;
      scanType?: string;
      installCommand?: string;
      buildCommand?: string;
      runCommand?: string;
      testCommand?: string;
    }) => {
      return qubeService.triggerScan(qubeId, {
        commitSha,
        scanType,
        installCommand,
        buildCommand,
        runCommand,
        testCommand,
      });
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.scans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.scans.byQube(variables.qubeId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.qubes.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.vulnerabilities.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      toast.success('Security scan initiated successfully');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Failed to trigger scan';
      toast.error(msg);
    },
  });
}

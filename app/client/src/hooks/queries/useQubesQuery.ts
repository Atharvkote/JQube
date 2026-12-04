// JQube — Qubes & Repositories Feature Query Hooks (TS)
// Standardized server-state management using TanStack Query.

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { qubeService } from '@/services/qube-service';
import { queryKeys } from '@/constants/query-keys';
import { toast } from 'sonner';
import type { Qube, UpdateQubeDTO, CreateQubeDTO } from '@/types';

/**
 * Fetch all imported security Qubes.
 */
export function useQubesQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.qubes.list(),
    queryFn: () => qubeService.getQubes(),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 2, // 2 minutes
  });
}

/**
 * Fetch a single security Qube by ID.
 */
export function useQubeQuery(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.qubes.detail(id),
    queryFn: () => qubeService.getQubeById(id),
    enabled: !!id && (options?.enabled ?? true),
    staleTime: 1000 * 60 * 5,
  });
}

/**
 * Fetch findings for a specific Qube.
 */
export function useQubeFindingsQuery(qubeId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.qubes.findings(qubeId),
    queryFn: () => qubeService.getQubeFindings(qubeId),
    enabled: !!qubeId && (options?.enabled ?? true),
    staleTime: 1000 * 60 * 1,
  });
}

/**
 * Fetch GitHub repositories merged with existing Qube states.
 */
export function useAllRepositoriesWithQubesQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.qubes.reposWithQubes(),
    queryFn: () => qubeService.getAllRepositoriesWithQubes(),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 2,
  });
}

/**
 * Mutation hook to import a new Qube.
 */
export function useCreateQubeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dto: CreateQubeDTO) => qubeService.createQube(dto),
    onSuccess: (newQube: Qube) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.qubes.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      toast.success(`Qube "${newQube.qubeName || newQube.name}" imported successfully`);
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Failed to import Qube';
      toast.error(msg);
    },
  });
}

/**
 * Mutation hook to update an existing Qube.
 */
export function useUpdateQubeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateQubeDTO }) =>
      qubeService.updateQube(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.qubes.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.qubes.detail(variables.id) });
      toast.success('Qube configuration updated successfully');
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || 'Failed to update Qube';
      toast.error(msg);
    },
  });
}

/**
 * Mutation hook to unlink/delete a Qube.
 */
export function useDeleteQubeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => qubeService.removeQube(id),
    onSuccess: (_data, id: string) => {
      // Optimistically remove from cached qube list immediately
      queryClient.setQueryData(queryKeys.qubes.list(), (old: Qube[] | undefined) =>
        old ? old.filter((q) => q.id !== id) : []
      );
      // Invalidate all related caches so findings, scans, and dashboard update instantly
      queryClient.invalidateQueries({ queryKey: queryKeys.qubes.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.scans.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.vulnerabilities.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      toast.success('Qube unlinked from workspace');
    },
    onError: (err: any, id: string) => {
      const msg = err?.response?.data?.message || err?.message || '';
      // If the qube was already deleted on the server, reconcile cache and notify user
      if (
        err?.response?.status === 404 ||
        msg.toLowerCase().includes('not found') ||
        msg.toLowerCase().includes('has been deleted')
      ) {
        queryClient.setQueryData(queryKeys.qubes.list(), (old: Qube[] | undefined) =>
          old ? old.filter((q) => q.id !== id) : []
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.qubes.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.scans.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.vulnerabilities.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
        toast.info('Qube was already deleted from workspace');
        return;
      }
      toast.error(msg || 'Failed to remove Qube');
    },
  });
}

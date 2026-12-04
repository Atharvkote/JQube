import React, { createContext, useState, useCallback, useMemo, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/useAuth';
import type { Vulnerability, ScanHistoryItem, RemediationHistoryItem } from '@/types';
import {
  qubeService,
  mapScanFindingToVulnerability,
  mapScanSummaryToScanHistoryItem,
} from '@/features/qubes/services/qube.service';
import { remediationService } from '@/features/remediation/services/remediation.service';
import { queryKeys } from '@/shared/constants/query-keys';

// scan context value interface
export interface ScanContextValue {
  vulnerabilities: Vulnerability[];
  scanHistory: ScanHistoryItem[];
  remediationHistory: RemediationHistoryItem[];
  loading: boolean;
  addRemediationEntry: (entry: RemediationHistoryItem) => void;
  refreshScans: () => Promise<void>;
  refreshVulnerabilities: () => Promise<void>;
}

// create scan context
export const ScanContext = createContext<ScanContextValue | undefined>(undefined);

// provider component
export function ScanProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [vulnerabilities, setVulnerabilities] = useState<Vulnerability[]>([]);
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [remediationHistory, setRemediationHistory] = useState<RemediationHistoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchScans = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const rawScans = await queryClient.fetchQuery({
        queryKey: [...queryKeys.scans.list(), 'raw'],
        queryFn: () => qubeService.getAllScans(),
        staleTime: 1000 * 60 * 1,
      });
      const mapped = rawScans.map(mapScanSummaryToScanHistoryItem);
      setScanHistory(mapped);
    } catch (err) {
      console.error('Failed to fetch scans:', err);
    }
  }, [isAuthenticated, queryClient]);

  const fetchFindings = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const rawFindings = await queryClient.fetchQuery({
        queryKey: [...queryKeys.vulnerabilities.list(), 'raw'],
        queryFn: () => qubeService.getAllFindings(),
        staleTime: 1000 * 60 * 2,
      });
      const mapped = rawFindings.map(mapScanFindingToVulnerability);
      setVulnerabilities(mapped);
    } catch (err) {
      console.error('Failed to fetch findings:', err);
    }
  }, [isAuthenticated, queryClient]);

  const fetchRemediationHistory = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const candidates = await queryClient.fetchQuery({
        queryKey: queryKeys.remediation.history(),
        queryFn: () => remediationService.getRemediationHistory(),
        staleTime: 1000 * 60 * 2,
      }).catch(() => []);
      const mapped: RemediationHistoryItem[] = (candidates || []).map((c: any) => ({
        id: c.id,
        projectId: c.qubeId || '',
        vulnerabilityId: c.findingId || '',
        language: c.filePath?.endsWith('.java') ? 'java' : c.filePath?.endsWith('.py') ? 'python' : 'yaml',
        severity: (c.findingSeverity || 'HIGH') as any,
        originalCode: c.originalCode || '',
        fixedCode: c.patchedCode || '',
        summary: c.title || c.description || 'Automated Patch',
        confidence: 98,
        status: c.status || 'RESOLVED',
        createdAt: c.createdAt || new Date().toISOString(),
        pullRequestUrl: c.pullRequestUrl,
      }));
      setRemediationHistory(mapped);
    } catch (err) {
      console.error('Failed to fetch remediation history:', err);
    }
  }, [isAuthenticated, queryClient]);

  const fetchAll = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    await Promise.allSettled([fetchScans(), fetchFindings(), fetchRemediationHistory()]);
    setLoading(false);
  }, [isAuthenticated, fetchScans, fetchFindings, fetchRemediationHistory]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchAll();
    } else {
      setVulnerabilities([]);
      setScanHistory([]);
      setRemediationHistory([]);
      setLoading(false);
    }
  }, [isAuthenticated, fetchAll]);

  // append remediation entry to history log
  const addRemediationEntry = useCallback((entry: RemediationHistoryItem) => {
    setRemediationHistory((prev) => [entry, ...prev]);
  }, []);

  // memoized context values
  const value = useMemo<ScanContextValue>(
    () => ({
      vulnerabilities,
      scanHistory,
      remediationHistory,
      loading,
      addRemediationEntry,
      refreshScans: fetchScans,
      refreshVulnerabilities: fetchFindings,
    }),
    [vulnerabilities, scanHistory, remediationHistory, loading, addRemediationEntry, fetchScans, fetchFindings]
  );

  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>;
}

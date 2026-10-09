import React, { createContext, useState, useCallback, useMemo, useEffect } from 'react';
import type { Vulnerability, ScanHistoryItem, RemediationHistoryItem } from '@/types';
import { MOCK_REMEDIATION_HISTORY } from '@/constants/mock-data';
import {
  qubeService,
  mapScanFindingToVulnerability,
  mapScanSummaryToScanHistoryItem,
} from '@/services/qube-service';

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
  const [vulnerabilities, setVulnerabilities] = useState<Vulnerability[]>([]);
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [remediationHistory, setRemediationHistory] = useState<RemediationHistoryItem[]>(MOCK_REMEDIATION_HISTORY);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchScans = useCallback(async () => {
    try {
      const rawScans = await qubeService.getAllScans();
      const mapped = rawScans.map(mapScanSummaryToScanHistoryItem);
      setScanHistory(mapped);
    } catch (err) {
      console.error('Failed to fetch scans:', err);
    }
  }, []);

  const fetchFindings = useCallback(async () => {
    try {
      const rawFindings = await qubeService.getAllFindings();
      const mapped = rawFindings.map(mapScanFindingToVulnerability);
      setVulnerabilities(mapped);
    } catch (err) {
      console.error('Failed to fetch findings:', err);
    }
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    await Promise.allSettled([fetchScans(), fetchFindings()]);
    setLoading(false);
  }, [fetchScans, fetchFindings]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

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

import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useScansQuery, useQubesQuery } from '@/hooks/queries';
import { isScanForQube } from '@/features/qubes/services/qube.service';
import { toast } from 'sonner';
import type { ScanHistoryMetricsData } from '../types/scanHistory.types';

export function useScanHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQubeId = searchParams.get('qubeId') || '';

  const {
    data: scanHistory = [],
    isLoading: scansLoading,
    refetch: refetchScans,
  } = useScansQuery();

  const {
    data: qubes = [],
    isLoading: qubesLoading,
  } = useQubesQuery();

  const scanLoading = scansLoading || qubesLoading;

  const [selectedQubeId, setSelectedQubeId] = useState<string>(urlQubeId);
  const [selectedQube, setSelectedQube] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const itemsPerPage = 10;

  useEffect(() => {
    if (selectedQubeId && qubes.length > 0) {
      const found = qubes.find((q) => q.id === selectedQubeId);
      setSelectedQube(found || null);
    } else if (!selectedQubeId) {
      setSelectedQube(null);
    }
  }, [selectedQubeId, qubes]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetchScans();
    setTimeout(() => setIsRefreshing(false), 600);
    toast.success('Scan execution history refreshed');
  };

  const handleSelectQubeFilter = (qubeId: string) => {
    setSelectedQubeId(qubeId);
    setCurrentPage(1);
    if (qubeId) {
      setSearchParams({ qubeId });
    } else {
      setSearchParams({});
    }
  };

  const copyJobId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    toast.success(`Job ID #${id.substring(0, 8)} copied to clipboard`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredHistory = useMemo(() => {
    return scanHistory.filter((scan) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        (scan.id || '').toLowerCase().includes(q) ||
        (scan.repository || '').toLowerCase().includes(q) ||
        (scan.trigger || '').toLowerCase().includes(q) ||
        (scan.branch || '').toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'All' || scan.status === statusFilter;

      let matchesRepo = true;
      if (selectedQube) {
        matchesRepo = isScanForQube(scan, selectedQube);
      }

      return matchesSearch && matchesStatus && matchesRepo;
    });
  }, [scanHistory, searchTerm, statusFilter, selectedQube]);

  const totalPages = Math.ceil(filteredHistory.length / itemsPerPage) || 1;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredHistory.slice(indexOfFirstItem, indexOfLastItem);

  const metrics: ScanHistoryMetricsData = useMemo(() => {
    const completedCount = scanHistory.filter((s) => s.status === 'Completed').length;
    const scanningCount = scanHistory.filter((s) => s.status === 'Scanning').length;
    const totalFindingsAcrossScans = scanHistory.reduce((acc, s) => acc + (s.totalIssues || 0), 0);

    return {
      totalScans: scanHistory.length,
      completedCount,
      scanningCount,
      totalFindingsAcrossScans,
    };
  }, [scanHistory]);

  return {
    scanHistory,
    qubes,
    scanLoading,
    selectedQubeId,
    selectedQube,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    currentPage,
    setCurrentPage,
    isRefreshing,
    copiedId,
    filteredHistory,
    currentItems,
    totalPages,
    metrics,
    handleRefresh,
    handleSelectQubeFilter,
    copyJobId,
  };
}

import { useState, useMemo, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import type { ChartTimeRange, FilterState, EnrichedLog } from '../types/webhook.types';
import { webhookService, WebhookDelivery } from '../services/webhook.service';

export function useWebhookLogs() {
  const [logs, setLogs] = useState<EnrichedLog[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);
  const [isLiveSimulating, setIsLiveSimulating] = useState<boolean>(false);
  const [selectedLog, setSelectedLog] = useState<EnrichedLog | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isPayloadExpanded, setIsPayloadExpanded] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'failed' | 'insights'>('all');
  const [chartTimeRange, setChartTimeRange] = useState<ChartTimeRange>('24H');
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [highlightedRowId, setHighlightedRowId] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    provider: 'all',
    eventType: 'all',
    status: 'all',
    timeRange: 'all',
  });
  const [showFilterBar, setShowFilterBar] = useState(false);

  const mapDeliveryToLog = useCallback((d: WebhookDelivery): EnrichedLog => {
    const isFailed = d.processingStatus === 'FAILED';
    const parts = (d.repositoryFullName || '').split('/');
    const repoName = parts[1] || parts[0] || 'repository';

    return {
      id: d.id,
      receivedAt: d.createdAt ? new Date(d.createdAt).toLocaleTimeString() : new Date().toLocaleTimeString(),
      provider: 'github',
      eventType: d.eventType || 'push',
      repository: repoName,
      branch: 'main',
      commitHash: (d.payloadHash || '').substring(0, 7) || 'HEAD',
      status: isFailed ? 'FAILED' : 'SCANNED',
      durationMs: 120,
      author: 'github-webhook',
      ipAddress: '140.82.112.4',
      signatureVerified: true,
      sizeBytes: 2048,
      errorReason: isFailed ? (d.errorMessage || 'Webhook processing failed') : undefined,
      payload: JSON.stringify(
        {
          deliveryGuid: d.deliveryGuid,
          eventType: d.eventType,
          repository: d.repositoryFullName,
          status: d.processingStatus,
          processedAt: d.processedAt,
          errorMessage: d.errorMessage,
        },
        null,
        2
      ),
    };
  }, []);

  const loadWebhookLogs = useCallback(async () => {
    setIsLoading(true);
    try {
      const pageData = await webhookService.getDeliveries({
        eventType: filters.eventType !== 'all' ? filters.eventType : undefined,
      });

      if (pageData && pageData.content) {
        setLogs(pageData.content.map(mapDeliveryToLog));
      } else {
        setLogs([]);
      }
    } catch (err: any) {
      console.error('Failed to load webhook delivery records:', err);
      setLogs([]);
    } finally {
      setIsLoading(false);
    }
  }, [filters.eventType, mapDeliveryToLog]);

  useEffect(() => {
    loadWebhookLogs();
  }, [loadWebhookLogs]);

  // Polling if live monitoring is enabled by operator
  useEffect(() => {
    if (!isLiveSimulating) return;
    const interval = setInterval(() => {
      loadWebhookLogs();
    }, 10000);
    return () => clearInterval(interval);
  }, [isLiveSimulating, loadWebhookLogs]);

  const handleRetryWebhook = useCallback(async (id: string) => {
    setIsRetrying(true);
    try {
      await webhookService.retryDelivery(id);
      toast.success('Webhook delivery redelivery dispatched successfully.');
      await loadWebhookLogs();
    } catch (err: any) {
      toast.error('Failed to retry webhook delivery: ' + (err.message || 'Server error'));
    } finally {
      setIsRetrying(false);
    }
  }, [loadWebhookLogs]);

  // Global search shortcut Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        const searchInput = document.getElementById('webhook-search-input');
        if (searchInput) searchInput.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (filters.search.trim()) {
        const query = filters.search.toLowerCase();
        const matchSearch =
          log.repository.toLowerCase().includes(query) ||
          log.commitHash.toLowerCase().includes(query) ||
          log.eventType.toLowerCase().includes(query) ||
          log.branch.toLowerCase().includes(query) ||
          log.author.toLowerCase().includes(query) ||
          log.id.toLowerCase().includes(query);

        if (!matchSearch) return false;
      }

      if (filters.provider !== 'all' && log.provider !== filters.provider) return false;
      if (filters.eventType !== 'all' && log.eventType.toLowerCase() !== filters.eventType.toLowerCase()) return false;
      if (filters.status !== 'all' && log.status.toLowerCase() !== filters.status.toLowerCase()) return false;

      return true;
    });
  }, [logs, filters]);

  const failedLogs = useMemo(() => logs.filter((l) => l.status === 'FAILED'), [logs]);

  const chartData = useMemo(() => {
    if (logs.length === 0) {
      return [
        { time: '00:00', events: 0, success: 0, failed: 0 },
        { time: '06:00', events: 0, success: 0, failed: 0 },
        { time: '12:00', events: 0, success: 0, failed: 0 },
        { time: '18:00', events: 0, success: 0, failed: 0 },
      ];
    }
    const grouped: Record<string, { events: number; success: number; failed: number }> = {};
    logs.forEach((log) => {
      const hour = log.receivedAt.split(':')[0] + ':00';
      if (!grouped[hour]) {
        grouped[hour] = { events: 0, success: 0, failed: 0 };
      }
      grouped[hour].events++;
      if (log.status === 'FAILED') {
        grouped[hour].failed++;
      } else {
        grouped[hour].success++;
      }
    });
    return Object.entries(grouped).map(([time, stats]) => ({
      time,
      ...stats,
    }));
  }, [logs]);

  const metrics = useMemo(() => {
    const total = logs.length;
    const failed = failedLogs.length;
    const successRate = total > 0 ? (((total - failed) / total) * 100).toFixed(1) : '100.0';
    return {
      total,
      failed,
      successRate,
      avgLatencyMs: 120,
    };
  }, [logs, failedLogs]);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success('Copied payload to clipboard.');
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleCopy = (text: string, field: string) => {
    copyToClipboard(text, field);
  };

  const handleManualRefresh = () => {
    loadWebhookLogs();
    toast.success('Webhook delivery log refreshed.');
  };

  const handleExport = (format: 'JSON' | 'CSV') => {
    if (format === 'JSON') {
      const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `webhook-deliveries-${Date.now()}.json`;
      a.click();
    } else {
      const csv = ['id,provider,eventType,repository,status,receivedAt']
        .concat(logs.map((l) => `${l.id},${l.provider},${l.eventType},${l.repository},${l.status},${l.receivedAt}`))
        .join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `webhook-deliveries-${Date.now()}.csv`;
      a.click();
    }
    toast.success(`Exported webhook logs as ${format}`);
  };

  const handleRowClick = (log: EnrichedLog) => {
    setSelectedLog(log);
    setIsDrawerOpen(true);
  };

  const handleOpenDrawer = (log: EnrichedLog) => {
    handleRowClick(log);
  };

  const handleClearFilters = () => {
    setFilters({
      search: '',
      provider: 'all',
      eventType: 'all',
      status: 'all',
      timeRange: 'all',
    });
  };

  return {
    logs,
    filteredLogs,
    failedLogs,
    metrics,
    chartData,
    isLoading,
    isRetrying,
    isLiveSimulating,
    setIsLiveSimulating,
    selectedLog,
    isDrawerOpen,
    isPayloadExpanded,
    copiedField,
    activeTab,
    chartTimeRange,
    openDropdownId,
    highlightedRowId,
    filters,
    showFilterBar,
    setSelectedLog,
    setIsDrawerOpen,
    setIsPayloadExpanded,
    setActiveTab,
    setChartTimeRange,
    setOpenDropdownId,
    setFilters,
    setShowFilterBar,
    copyToClipboard,
    handleCopy,
    handleRowClick,
    handleOpenDrawer,
    handleClearFilters,
    handleRetryWebhook,
    handleManualRefresh,
    handleExport,
    refresh: loadWebhookLogs,
  };
}

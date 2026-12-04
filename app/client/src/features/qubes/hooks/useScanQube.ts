import { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ENV } from '@/app/config/environment';
import type { Qube } from '@/types';
import { qubeService } from '@/features/qubes/services/qube.service';
import type {
  ScanStage,
  ToolStatus,
  FindingItem,
  SeverityCounts,
} from '../types/scanQube.types';

export function useScanQube() {
  const location = useLocation();
  const { qubeId: routeQubeId } = useParams<{ qubeId?: string }>();

  // Available Qubes list for switcher & direct sidebar navigation
  const [qubes, setQubes] = useState<Qube[]>([]);
  const [selectedQube, setSelectedQube] = useState<Qube | null>(
    (location.state?.qube as Qube) || null
  );
  const [loadingQubes, setLoadingQubes] = useState(false);
  const [isQubeDropdownOpen, setIsQubeDropdownOpen] = useState(false);

  // Scan telemetry & stream states
  const [activeTab, setActiveTab] = useState<'logs' | 'findings'>('logs');
  const [logs, setLogs] = useState<string[]>([]);
  const [currentStage, setCurrentStage] = useState<ScanStage>('QUEUED');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [commitSha, setCommitSha] = useState<string>('HEAD');
  const [isScanning, setIsScanning] = useState(false);
  const [isAutoScroll, setIsAutoScroll] = useState(true);
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [logFilterLevel, setLogFilterLevel] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS'>('ALL');
  const [elapsedTime, setElapsedTime] = useState(0);

  const [toolStatuses, setToolStatuses] = useState<Record<string, ToolStatus>>({
    SEMGREP: 'PENDING',
    GITLEAKS: 'PENDING',
    TRIVY: 'PENDING',
  });

  const [severityCounts, setSeverityCounts] = useState<SeverityCounts>({
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    total: 0,
  });

  const [findings, setFindings] = useState<FindingItem[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // 1. Fetch all Qubes on mount to support direct sidebar navigation
  useEffect(() => {
    let isMounted = true;
    const fetchQubes = async () => {
      setLoadingQubes(true);
      try {
        const list = await qubeService.getAllQubes();
        if (isMounted) {
          setQubes(list);
          if (!selectedQube && list.length > 0) {
            const matched = routeQubeId
              ? list.find((q) => q.id === routeQubeId || q.repoName === routeQubeId)
              : list[0];
            setSelectedQube(matched || list[0]);
          }
        }
      } catch (err) {
        console.error('Failed to load Qubes:', err);
      } finally {
        if (isMounted) setLoadingQubes(false);
      }
    };

    fetchQubes();
    return () => {
      isMounted = false;
    };
  }, [routeQubeId]);

  // Elapsed timer when scan is active
  useEffect(() => {
    if (isScanning) {
      const startTime = Date.now() - elapsedTime * 1000;
      timerRef.current = setInterval(() => {
        setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isScanning]);

  // Autoscroll viewport smoothly
  useEffect(() => {
    if (isAutoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, isAutoScroll]);

  // Load existing / latest scan details for the selected Qube
  const loadScanDetails = async (jobId?: string) => {
    if (!selectedQube) return;
    try {
      let detail: any = null;
      if (jobId) {
        detail = await qubeService.getScanDetail(jobId);
      } else {
        detail = await qubeService.getLatestScan(selectedQube.id);
      }

      if (detail) {
        if (detail.id) setActiveJobId(detail.id);
        if (detail.commitSha && !detail.commitSha.startsWith('000000')) {
          setCommitSha(detail.commitSha);
        }
        setSeverityCounts({
          critical: detail.criticalCount || 0,
          high: detail.highCount || 0,
          medium: detail.mediumCount || 0,
          low: detail.lowCount || 0,
          total: detail.totalFindings || 0,
        });

        if (detail.toolRuns) {
          const updated: Record<string, ToolStatus> = { ...toolStatuses };
          detail.toolRuns.forEach((tr: any) => {
            if (tr.toolName) {
              updated[tr.toolName.toUpperCase()] = tr.status as ToolStatus;
            }
          });
          setToolStatuses(updated);
        }

        if (detail.findings && detail.findings.length > 0) {
          setFindings(detail.findings);
        }

        if (detail.status === 'COMPLETED') {
          setCurrentStage('COMPLETED');
          setIsScanning(false);
        } else if (detail.status === 'FAILED') {
          setCurrentStage('FAILED');
          setIsScanning(false);
        } else if (detail.status === 'RUNNING') {
          setIsScanning(true);
        }
      }
    } catch (err) {
      console.error('Failed to load scan details:', err);
    }
  };

  // Connect or reconnect SSE log stream
  const connectSSE = (qubeId: string) => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const rawUrl = ENV.SERVER_URL.replace(/\/v1$/, '');
    const apiPrefix = rawUrl.endsWith('/api') ? rawUrl : `${rawUrl}/api`;
    const token = localStorage.getItem('jqube_auth_token');
    const sseUrl = token
      ? `${apiPrefix}/scans/stream/${qubeId}?token=${encodeURIComponent(token)}`
      : `${apiPrefix}/scans/stream/${qubeId}`;

    const eventSource = new EventSource(sseUrl);
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      const data = event.data;
      setLogs((prev) => [...prev, data]);

      // Telemetry stage progression mapping
      if (data.includes('WORKSPACE_READY') || data.includes('Workspace checked out')) {
        setCurrentStage('PREPARING_WORKSPACE');
        const match = data.match(/at commit\s+([a-fA-F0-9]{7,40})/i);
        if (match && match[1] && !match[1].startsWith('000000')) {
          setCommitSha(match[1]);
        }
      } else if (data.includes('Starting SEMGREP') || data.includes('SEMGREP scan container')) {
        setCurrentStage('SEMGREP_SCAN');
        setToolStatuses((prev) => ({ ...prev, SEMGREP: 'RUNNING' }));
      } else if (data.includes('Starting GITLEAKS') || data.includes('GITLEAKS scan container')) {
        setCurrentStage('GITLEAKS_SCAN');
        setToolStatuses((prev) => ({ ...prev, GITLEAKS: 'RUNNING' }));
      } else if (data.includes('Starting TRIVY') || data.includes('TRIVY scan container')) {
        setCurrentStage('TRIVY_SCAN');
        setToolStatuses((prev) => ({ ...prev, TRIVY: 'RUNNING' }));
      }

      if (data.includes('SEMGREP completed')) {
        setToolStatuses((prev) => ({ ...prev, SEMGREP: 'SUCCEEDED' }));
      }
      if (data.includes('GITLEAKS completed')) {
        setToolStatuses((prev) => ({ ...prev, GITLEAKS: 'SUCCEEDED' }));
      }
      if (data.includes('TRIVY completed')) {
        setToolStatuses((prev) => ({ ...prev, TRIVY: 'SUCCEEDED' }));
      }

      if (data.includes('[SUCCESS]') || data.includes('SCAN_COMPLETED')) {
        setCurrentStage('COMPLETED');
        setIsScanning(false);
        eventSource.close();
        toast.success('Security scan completed successfully!');
        setTimeout(() => loadScanDetails(), 800);
      } else if (data.includes('[ERROR]') || data.includes('SCAN_FAILED')) {
        setCurrentStage('FAILED');
        setIsScanning(false);
        eventSource.close();
        toast.error('Security scan failed. Review terminal logs.');
        setTimeout(() => loadScanDetails(), 800);
      }
    };

    eventSource.onerror = (err) => {
      console.warn('SSE stream closed or interrupted:', err);
      setTimeout(() => loadScanDetails(), 1500);
    };
  };

  // Start a fresh scan execution
  const handleTriggerScan = async () => {
    if (!selectedQube) {
      toast.error('Please select a Qube repository first.');
      return;
    }

    try {
      setIsScanning(true);
      setCurrentStage('INITIALIZING');
      setElapsedTime(0);
      setLogs([]);
      setToolStatuses({
        SEMGREP: 'PENDING',
        GITLEAKS: 'PENDING',
        TRIVY: 'PENDING',
      });
      setFindings([]);

      toast.promise(qubeService.startScan(selectedQube.id), {
        loading: `Dispatched scan for ${selectedQube.qubeName}...`,
        success: (res) => {
          if (res?.data?.id) {
            setActiveJobId(res.data.id);
            if (res.data.commitSha) setCommitSha(res.data.commitSha);
          }
          connectSSE(selectedQube.id);
          return 'Docker security engines initialized!';
        },
        error: 'Failed to start scan. Ensure backend scanner is running.',
      });
    } catch (err: any) {
      console.error('Trigger scan error:', err);
      setIsScanning(false);
      setCurrentStage('FAILED');
      toast.error('Failed to trigger scan pipeline.');
    }
  };

  // Initial load when selectedQube changes
  useEffect(() => {
    if (!selectedQube) return;

    let isMounted = true;
    const initQubeState = async () => {
      await loadScanDetails();

      try {
        const pastLogs = await qubeService.getQubeLogs(selectedQube.id);
        if (pastLogs && pastLogs.length > 0 && isMounted) {
          setLogs(pastLogs.map((l: any) => `[${l.source || 'SCANNER'}] ${l.message}`));
        }
      } catch (_) {}

      if (location.state?.autoStart && isMounted) {
        handleTriggerScan();
      } else {
        connectSSE(selectedQube.id);
      }
    };

    initQubeState();

    return () => {
      isMounted = false;
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, [selectedQube?.id]);

  // Copy logs to clipboard
  const handleCopyLogs = () => {
    if (logs.length === 0) return;
    navigator.clipboard.writeText(logs.join('\n'));
    toast.success(`Copied ${logs.length} terminal log lines to clipboard`);
  };

  // Export logs to .log file
  const handleDownloadLogs = () => {
    if (logs.length === 0) return;
    const blob = new Blob([logs.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jqube-${selectedQube?.repoName || 'scan'}-${Date.now()}.log`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Downloaded raw terminal logs');
  };

  // Filter logs based on search query & log level
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (logFilterLevel !== 'ALL') {
        if (!log.toUpperCase().includes(`[${logFilterLevel}]`)) {
          return false;
        }
      }
      if (logSearchQuery.trim()) {
        return log.toLowerCase().includes(logSearchQuery.toLowerCase());
      }
      return true;
    });
  }, [logs, logFilterLevel, logSearchQuery]);

  // Stage helper
  const getStageState = (stageId: ScanStage) => {
    const stageOrder: ScanStage[] = [
      'QUEUED',
      'INITIALIZING',
      'PREPARING_WORKSPACE',
      'SEMGREP_SCAN',
      'GITLEAKS_SCAN',
      'TRIVY_SCAN',
      'COMPLETED',
      'FAILED',
    ];
    const currentIndex = stageOrder.indexOf(currentStage);
    const thisIndex = stageOrder.indexOf(stageId);

    if (currentStage === 'FAILED' && thisIndex >= currentIndex) return 'pending';
    if (thisIndex < currentIndex) return 'completed';
    if (thisIndex === currentIndex) return 'active';
    return 'pending';
  };

  const getSeverityBadgeClass = (sev: string) => {
    switch (sev.toUpperCase()) {
      case 'CRITICAL':
        return 'bg-red-500/15 text-red-400 border-red-500/30';
      case 'HIGH':
        return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      case 'MEDIUM':
        return 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30';
      case 'LOW':
        return 'bg-blue-500/15 text-blue-400 border-blue-500/30';
      default:
        return 'bg-zinc-800 text-zinc-400 border-zinc-700';
    }
  };

  // Format commit hash so all-zeros dummy hashes are never shown
  const displayCommit = useMemo(() => {
    if (!commitSha || commitSha.startsWith('000000') || commitSha.toUpperCase() === 'HEAD') {
      return 'HEAD (latest)';
    }
    return commitSha.substring(0, 7);
  }, [commitSha]);

  return {
    qubes,
    selectedQube,
    setSelectedQube,
    loadingQubes,
    isQubeDropdownOpen,
    setIsQubeDropdownOpen,
    activeTab,
    setActiveTab,
    logs,
    setLogs,
    currentStage,
    activeJobId,
    commitSha,
    displayCommit,
    isScanning,
    isAutoScroll,
    setIsAutoScroll,
    logSearchQuery,
    setLogSearchQuery,
    logFilterLevel,
    setLogFilterLevel,
    elapsedTime,
    toolStatuses,
    severityCounts,
    findings,
    scrollRef,
    filteredLogs,
    getStageState,
    getSeverityBadgeClass,
    handleTriggerScan,
    loadScanDetails,
    handleCopyLogs,
    handleDownloadLogs,
  };
}

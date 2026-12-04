import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ENV } from '@/app/config/environment';
import { qubeService } from '@/features/qubes/services/qube.service';
import { remediationService, RemediationCandidate } from '@/features/remediation/services/remediation.service';
import {
  StageStatus,
  PipelineCatalogItem,
} from '../types/pipeline.types';
import {
  buildPipelineStages,
  getCurrentNodeInfo,
  getStageFindings,
} from '../utils/pipelineStageMapper';

export function usePipelines() {
  const { runId: paramRunId } = useParams<{ runId?: string }>();
  const navigate = useNavigate();

  // View Mode: 'runs' vs 'graph'
  const [viewMode, setViewMode] = useState<'runs' | 'graph'>(paramRunId ? 'graph' : 'runs');
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'active' | 'success' | 'failed'>('all');
  const [rowDensity, setRowDensity] = useState<'S' | 'M' | 'L'>('M');

  const [scans, setScans] = useState<any[]>([]);
  const [qubes, setQubes] = useState<any[]>([]);
  const [findings, setFindings] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<RemediationCandidate[]>([]);
  const [selectedScanId, setSelectedScanId] = useState<string>('');
  const [scanLogs, setScanLogs] = useState<any[]>([]);
  const [inspectorTab, setInspectorTab] = useState<'logs' | 'findings'>('logs');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Terminal Viewer & Live Stream Controls
  const [terminalViewMode, setTerminalViewMode] = useState<'steps' | 'stream'>('steps');
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');
  const [logFilterLevel, setLogFilterLevel] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS'>('ALL');
  const [isAutoScroll, setIsAutoScroll] = useState<boolean>(true);
  const terminalScrollRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Pre-flight execution commands modal state
  const [isPreflightModalOpen, setIsPreflightModalOpen] = useState<boolean>(false);
  const [preflightQube, setPreflightQube] = useState<{ id: string; name: string; branch: string } | null>(null);
  const [installCommand, setInstallCommand] = useState<string>('npm install');
  const [buildCommand, setBuildCommand] = useState<string>('npm run build');
  const [runCommand, setRunCommand] = useState<string>('npm start');
  const [testCommand, setTestCommand] = useState<string>('npm test');

  useEffect(() => {
    if (paramRunId) {
      setViewMode('graph');
    }
  }, [paramRunId]);

  // Active Navigation Tab: 'pipeline' | 'changes' | 'tests' | 'artifacts'
  const [activeTab, setActiveTab] = useState<'pipeline' | 'changes' | 'tests' | 'artifacts'>('pipeline');

  // Selected Stage / Parallel Branch in the Pipeline Graph
  const [selectedNodeId, setSelectedNodeId] = useState<string>('stage-scanners-semgrep');
  const [expandedStepIds, setExpandedStepIds] = useState<Set<string>>(new Set(['step-semgrep-run']));
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Load live data from server
  const loadData = async () => {
    try {
      setIsRefreshing(true);
      const [scansRes, qubesRes, findingsRes, candRes] = await Promise.allSettled([
        qubeService.getAllScans(),
        qubeService.getQubes(),
        qubeService.getAllFindings(),
        remediationService.getRemediationHistory(),
      ]);

      const loadedScans = scansRes.status === 'fulfilled' ? scansRes.value || [] : [];
      const loadedQubes = qubesRes.status === 'fulfilled' ? qubesRes.value || [] : [];
      const loadedFindings = findingsRes.status === 'fulfilled' ? findingsRes.value || [] : [];
      const loadedCandidates = candRes.status === 'fulfilled' ? candRes.value || [] : [];

      setScans(loadedScans);
      setQubes(loadedQubes);
      setFindings(loadedFindings);
      setCandidates(loadedCandidates);

      if (loadedScans.length > 0) {
        const targetId = paramRunId && loadedScans.some((s: any) => s.jobId === paramRunId || s.id === paramRunId)
          ? paramRunId
          : loadedScans[0].jobId || loadedScans[0].id;
        setSelectedScanId(targetId);
      }
    } catch (err) {
      console.warn('Failed to load pipeline observatory data:', err);
      if (isRefreshing) {
        toast.error('Failed to sync pipeline observatory status');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Sync scan logs when selected scan changes
  useEffect(() => {
    if (!selectedScanId) return;
    const active = scans.find((s) => s.jobId === selectedScanId || s.id === selectedScanId);
    const qubeId = active?.qubeId || (qubes.length > 0 ? qubes[0].id : null);

    async function fetchHistoricalLogs() {
      if (!qubeId) return;
      try {
        const qubeLogs = await qubeService.getQubeLogs(qubeId);
        if (qubeLogs && qubeLogs.length > 0) {
          setScanLogs((prev) => {
            const existingMessages = new Set(prev.map((l) => l.message || l.raw || ''));
            const fresh = qubeLogs.filter((l: any) => !existingMessages.has(l.message || ''));
            return [...prev, ...fresh];
          });
        }
      } catch (err) {
        console.warn('Could not fetch historical scan logs:', err);
      }
    }
    fetchHistoricalLogs();

    // Setup live SSE stream if active
    const isLive = !active || active.status === 'RUNNING' || active.status === 'QUEUED';
    if (isLive && qubeId) {
      try {
        const rawUrl = ENV.SERVER_URL;
        const apiPrefix = rawUrl.endsWith('/api') ? rawUrl : `${rawUrl}/api`;
        const token = localStorage.getItem('jqube_auth_token');
        const sseUrl = token
          ? `${apiPrefix}/scans/${qubeId}/logs/stream?token=${encodeURIComponent(token)}`
          : `${apiPrefix}/scans/${qubeId}/logs/stream`;

        const es = new EventSource(sseUrl);
        eventSourceRef.current = es;

        es.onmessage = (event) => {
          if (event.data) {
            const data = event.data;
            let source = 'SCANNER';
            let message = data;
            const match = data.match(/^\[([A-Z0-9_\-]+)\]\s*(.*)$/i);
            if (match) {
              source = match[1];
              message = match[2];
            }
            setScanLogs((prev) => [...prev, { source, message, raw: data, timestamp: new Date().toISOString() }]);
          }
        };

        es.onerror = () => {
          es.close();
          eventSourceRef.current = null;
        };
      } catch (e) {
        console.warn('SSE stream error:', e);
      }
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [selectedScanId, scans, qubes]);

  // Catalog items calculation
  const pipelineCatalogItems: PipelineCatalogItem[] = useMemo(() => {
    const getTimeAgo = (dateStr?: string) => {
      if (!dateStr) return 'Just now';
      const diff = Date.now() - new Date(dateStr).getTime();
      const mins = Math.floor(diff / 60000);
      const hrs = Math.floor(mins / 60);
      const days = Math.floor(hrs / 24);
      if (days > 0) return `${days}d ago`;
      if (hrs > 0) return `${hrs}h ago`;
      if (mins > 0) return `${mins}m ago`;
      return 'Just now';
    };

    if (scans.length > 0) {
      let filtered = scans;
      if (catalogFilter === 'active') {
        filtered = scans.filter((s) => {
          const st = (s.status || '').toUpperCase();
          return st === 'RUNNING' || st === 'QUEUED';
        });
      } else if (catalogFilter === 'success') {
        filtered = scans.filter((s) => {
          const st = (s.status || '').toUpperCase();
          return st === 'COMPLETED' || st === 'SUCCESS';
        });
      } else if (catalogFilter === 'failed') {
        filtered = scans.filter((s) => (s.status || '').toUpperCase() === 'FAILED');
      }

      return filtered.map((s, idx) => {
        const matchingQube = qubes.find((q) => q.id === s.qubeId);
        const qName = s.qubeName || matchingQube?.qubeName || matchingQube?.repoName || matchingQube?.name || 'pipeline';
        const scanId = s.jobId || s.id || `scan-${idx}`;
        const runIdShort = scanId.substring(0, 8);
        const branch = s.branch || s.targetBranch || matchingQube?.defaultBranch || matchingQube?.targetBranch || 'main';
        const commit = s.commitSha ? s.commitSha.substring(0, 7) : 'HEAD';
        const sFindings = findings.filter((f) => f.scanJobId === scanId || f.qubeId === s.qubeId);
        const criticalCount = s.criticalCount ?? sFindings.filter((f) => (f.severity || '').toUpperCase() === 'CRITICAL').length;
        const totalFindings = s.totalFindings ?? sFindings.length;
        const st = (s.status || '').toUpperCase();
        const status: StageStatus = st === 'COMPLETED'
          ? 'SUCCESS'
          : st === 'FAILED'
          ? 'FAILED'
          : st === 'RUNNING'
          ? 'RUNNING'
          : 'QUEUED';

        const weather = status === 'FAILED' || criticalCount > 0
          ? 'stormy'
          : totalFindings > 0
          ? 'cloudy'
          : 'sunny';

        let duration = '1m 24s';
        if (s.startedAt && s.completedAt) {
          const diffMs = new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime();
          const secs = Math.max(1, Math.round(diffMs / 1000));
          duration = secs > 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
        }

        return {
          id: s.id || scanId,
          runId: scanId,
          runIdShort,
          name: qName,
          qubeId: s.qubeId || (matchingQube ? matchingQube.id : ''),
          branch,
          commit,
          timeAgo: getTimeAgo(s.startedAt || s.createdAt),
          duration,
          status,
          weather,
          totalFindings,
          criticalCount,
        };
      });
    }

    // If there are no scan runs, do not fabricate fake runs
    return [];
  }, [scans, qubes, findings, catalogFilter]);

  // Actions
  const handleOpenPipeline = (item: any) => {
    setSelectedScanId(item.runId || item.id);
    setViewMode('graph');
    navigate(`/pipelines/${item.runId || item.id}`);
  };

  const handleOpenPreflightModal = (qubeId?: string, qubeName?: string, branch?: string) => {
    const qId = qubeId || activeScan?.qubeId;
    const qName = qubeName || activeScan?.qubeName || 'pipeline';
    const qBranch = branch || activeScan?.branch || 'main';
    const lower = qName.toLowerCase();

    if (lower.includes('spring') || lower.includes('zero') || lower.includes('java')) {
      setInstallCommand('mvn clean install -DskipTests');
      setBuildCommand('mvn compile');
      setRunCommand('mvn spring-boot:run');
      setTestCommand('mvn test');
    } else if (lower.includes('python') || lower.includes('django') || lower.includes('fastapi')) {
      setInstallCommand('pip install -r requirements.txt');
      setBuildCommand('python -m compileall .');
      setRunCommand('python app.py');
      setTestCommand('pytest');
    } else {
      setInstallCommand('npm install');
      setBuildCommand('npm run build');
      setRunCommand('npm start');
      setTestCommand('npm test');
    }

    setPreflightQube({ id: qId, name: qName, branch: qBranch });
    setIsPreflightModalOpen(true);
  };

  const handleConfirmLaunchScan = async () => {
    if (!preflightQube || !preflightQube.id) {
      toast.error('No target repository selected for scan.');
      return;
    }

    setIsPreflightModalOpen(false);
    toast.loading(`Launching pipeline run on ${preflightQube.name}...`, { id: 'trigger-scan' });

    try {
      const res = await qubeService.triggerScan(preflightQube.id, {
        installCommand,
        buildCommand,
        runCommand,
        testCommand,
        scanType: 'ALL',
      });
      toast.success(`Pipeline run #${(res.jobId || res.id || '').substring(0, 8)} started!`, { id: 'trigger-scan' });
      await loadData();
      const newScanId = res.jobId || res.id;
      if (newScanId) {
        setSelectedScanId(newScanId);
        setViewMode('graph');
        setInspectorTab('logs');
        setExpandedStepIds(new Set(['step-git-checkout', 'step-env-init', 'step-semgrep-run']));
        navigate(`/pipelines/${newScanId}`);
      }
    } catch (err) {
      console.error('Failed to trigger pipeline run:', err);
      toast.error('Failed to dispatch pipeline scan', { id: 'trigger-scan' });
    }
  };

  const handleTriggerScan = async (qubeId: string, qubeName: string) => {
    handleOpenPreflightModal(qubeId, qubeName);
  };

  // Active scan item
  const activeScan = useMemo(() => {
    if (!scans || scans.length === 0) return null;
    return scans.find((s) => s.jobId === selectedScanId || s.id === selectedScanId) || scans[0];
  }, [scans, selectedScanId]);

  // Findings related to active scan
  const scanFindings = useMemo(() => {
    if (!activeScan) return [];
    const scanId = activeScan.id || activeScan.jobId;
    return findings.filter((f) => f.scanJobId === scanId || f.qubeId === activeScan.qubeId);
  }, [findings, activeScan]);

  // Candidate related to active scan
  const scanCandidate = useMemo(() => {
    if (!activeScan) return null;
    const scanId = activeScan.id || activeScan.jobId;
    return (
      candidates.find((c) => c.scanJobId === scanId || (activeScan.qubeId && c.qubeId === activeScan.qubeId)) ||
      null
    );
  }, [candidates, activeScan]);

  const isVerified = scanCandidate?.verificationStatus === 'PASSED';
  const isApproved = scanCandidate?.approved || false;
  const hasPR = Boolean(scanCandidate?.pullRequestUrl);

  // Construct Pipeline Stages Definition
  const pipelineStages = useMemo(() => {
    return buildPipelineStages({
      activeScan,
      scanFindings,
      scanCandidate,
      isVerified,
      isApproved,
      hasPR,
      scanLogs,
      installCommand,
      buildCommand,
      runCommand,
      testCommand,
    });
  }, [activeScan, scanFindings, scanCandidate, isVerified, isApproved, hasPR, scanLogs, installCommand, buildCommand, runCommand, testCommand]);

  const stageFindings = useMemo(() => {
    return getStageFindings(scanFindings, selectedNodeId);
  }, [scanFindings, selectedNodeId]);

  const currentNodeInfo = useMemo(() => {
    return getCurrentNodeInfo(pipelineStages, selectedNodeId);
  }, [pipelineStages, selectedNodeId]);

  // Auto-expand all steps of the active node
  useEffect(() => {
    if (currentNodeInfo && currentNodeInfo.steps && currentNodeInfo.steps.length > 0) {
      setExpandedStepIds((prev) => {
        const next = new Set(prev);
        currentNodeInfo.steps.forEach((s: any) => next.add(s.id));
        return next;
      });
    }
  }, [selectedNodeId, currentNodeInfo]);

  const toggleStepExpanded = (stepId: string) => {
    setExpandedStepIds((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) {
        next.delete(stepId);
      } else {
        next.add(stepId);
      }
      return next;
    });
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    toast.success(`Copied ${label} to clipboard`);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const overallSuccess = activeScan?.status === 'COMPLETED';
  const overallFailed = activeScan?.status === 'FAILED';
  const overallQueued = activeScan?.status === 'QUEUED';

  return {
    viewMode,
    setViewMode,
    catalogFilter,
    setCatalogFilter,
    rowDensity,
    setRowDensity,
    pipelineCatalogItems,
    handleOpenPipeline,
    handleOpenPreflightModal,
    handleTriggerScan,
    isPreflightModalOpen,
    setIsPreflightModalOpen,
    preflightQube,
    installCommand,
    setInstallCommand,
    buildCommand,
    setBuildCommand,
    runCommand,
    setRunCommand,
    testCommand,
    setTestCommand,
    handleConfirmLaunchScan,
    activeScan,
    scanFindings,
    scanCandidate,
    isVerified,
    isApproved,
    hasPR,
    overallSuccess,
    overallFailed,
    overallQueued,
    activeTab,
    setActiveTab,
    selectedScanId,
    setSelectedScanId,
    scans,
    pipelineStages,
    selectedNodeId,
    setSelectedNodeId,
    currentNodeInfo,
    stageFindings,
    expandedStepIds,
    toggleStepExpanded,
    terminalViewMode,
    setTerminalViewMode,
    logSearchQuery,
    setLogSearchQuery,
    logFilterLevel,
    setLogFilterLevel,
    isAutoScroll,
    setIsAutoScroll,
    scanLogs,
    setScanLogs,
    inspectorTab,
    setInspectorTab,
    copyToClipboard,
    copiedText,
    terminalScrollRef,
    navigate,
    isLoading,
    isRefreshing,
    loadData,
  };
}

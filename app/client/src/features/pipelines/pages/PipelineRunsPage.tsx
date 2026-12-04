// JQube — Pipeline Runs History & Deep Execution Inspector (TSX)

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { MdDoubleArrow } from "react-icons/md";
import {
  Workflow,
  ArrowLeft,
  Play,
  RotateCw,
  GitBranch,
  GitCommit,
  Clock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Eye,
  EyeOff,
  Terminal,
  Settings,
  Plus,
  ExternalLink,
  ChevronRight,
  Sun,
  CloudSun,
  CloudRain,
  Activity,
  Layers,
  Sparkles,
  RefreshCw,
  AlertTriangle,
  X,
} from 'lucide-react';
import { FaTrash } from 'react-icons/fa';
import ErrorBoundary from '@/core/errors/error-boundary';
import StatusIndicator from '@/shared/components/data-display/status-indicator';
import { pipelineService } from '../services/pipeline.service';
import { qubeService } from '@/features/qubes/services/qube.service';
import { remediationService } from '@/features/remediation/services/remediation.service';
import {
  QubePipelineModel,
  PipelineExecutionModel,
  StageStatus,
} from '../types/pipeline.types';
import {
  buildPipelineStages,
  getCurrentNodeInfo,
  getStageFindings,
} from '../utils/pipelineStageMapper';
import { PipelineGraphView } from '../components/PipelineGraphView';
import { PipelineInspector } from '../components/PipelineInspector';
import { PreflightModal } from '../components/PreflightModal';
import { ENV } from '@/app/config/environment';

export default function PipelineRunsPage() {
  const { pipelineId, runId } = useParams<{ pipelineId?: string; runId?: string }>();
  const navigate = useNavigate();

  // Pipeline metadata
  const [pipeline, setPipeline] = useState<QubePipelineModel | null>(null);
  const [executions, setExecutions] = useState<PipelineExecutionModel[]>([]);
  const [scans, setScans] = useState<any[]>([]);
  const [findings, setFindings] = useState<any[]>([]);
  const [qubes, setQubes] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isTriggering, setIsTriggering] = useState<boolean>(false);

  // Inspector & Deep Observatory state
  const [selectedRunId, setSelectedRunId] = useState<string | null>(runId || null);
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(Boolean(runId));
  const [activeTab, setActiveTab] = useState<'pipeline' | 'changes' | 'tests' | 'artifacts'>('pipeline');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('stage-scanners-semgrep');
  const [expandedStepIds, setExpandedStepIds] = useState<Set<string>>(new Set(['step-semgrep-run']));
  const [scanLogs, setScanLogs] = useState<any[]>([]);
  const [inspectorTab, setInspectorTab] = useState<'logs' | 'findings'>('logs');
  const [terminalViewMode, setTerminalViewMode] = useState<'steps' | 'stream'>('steps');
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');
  const [logFilterLevel, setLogFilterLevel] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS'>('ALL');
  const [isAutoScroll, setIsAutoScroll] = useState<boolean>(true);
  const terminalScrollRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Preflight launch modal
  const [isPreflightModalOpen, setIsPreflightModalOpen] = useState<boolean>(false);
  const [preflightQube, setPreflightQube] = useState<{ id: string; name: string; branch: string } | null>(null);
  const [installCommand, setInstallCommand] = useState<string>('npm install');
  const [buildCommand, setBuildCommand] = useState<string>('npm run build');
  const [runCommand, setRunCommand] = useState<string>('npm start');
  const [testCommand, setTestCommand] = useState<string>('npm test');

  // Load pipeline and all associated executions
  const loadPipelineAndRuns = async (silent = false) => {
    if (!pipelineId) return;
    try {
      if (!silent) setIsLoading(true);
      else setIsRefreshing(true);

      const [pipelineData, execsData, allScans, allFindings, allQubes, candData] = await Promise.allSettled([
        pipelineService.getPipeline(pipelineId),
        pipelineService.getExecutions(pipelineId, 0, 50),
        qubeService.getAllScans(),
        qubeService.getAllFindings(),
        qubeService.getQubes(),
        remediationService.getRemediationHistory(),
      ]);

      let pData: QubePipelineModel | null = null;
      if (pipelineData.status === 'fulfilled' && pipelineData.value) {
        pData = pipelineData.value;
        setPipeline(pData);
      }

      const loadedScans = allScans.status === 'fulfilled' ? allScans.value || [] : [];
      const loadedFindings = allFindings.status === 'fulfilled' ? allFindings.value || [] : [];
      const loadedQubes = allQubes.status === 'fulfilled' ? allQubes.value || [] : [];
      const loadedCandidates = candData.status === 'fulfilled' ? candData.value || [] : [];

      setScans(loadedScans);
      setFindings(loadedFindings);
      setQubes(loadedQubes);
      setCandidates(loadedCandidates);

      let loadedExecs: PipelineExecutionModel[] = [];
      if (execsData.status === 'fulfilled' && execsData.value) {
        const rawContent = (execsData.value as any).content || execsData.value;
        if (Array.isArray(rawContent)) {
          loadedExecs = rawContent;
        }
      }

      // If backend has no execution records yet, check if there are scans for this Qube
      if (loadedExecs.length === 0 && pData?.qubeId) {
        const matchingScans = loadedScans.filter((s: any) => s.qubeId === pData?.qubeId);
        if (matchingScans.length > 0) {
          loadedExecs = matchingScans.map((s: any, idx: number) => {
            const isScanOk = (s.status || '').toUpperCase() === 'COMPLETED';
            const isScanFail = (s.status || '').toUpperCase() === 'FAILED';
            const critCount = s.criticalCount || 0;
            const gatePassed = isScanOk && critCount === 0;

            return {
              id: s.jobId || s.id || `exec-${idx + 1}`,
              pipelineId: pipelineId,
              pipelineName: pData?.name || 'Pipeline',
              qubeId: pData?.qubeId || '',
              executionNumber: matchingScans.length - idx,
              triggerType: s.triggerType || 'WEBHOOK_PUSH',
              commitSha: s.commitSha || 'HEAD',
              branch: s.branch || s.targetBranch || pData?.branch || 'main',
              triggeredBy: s.triggeredBy || 'git-push',
              status: (isScanFail ? 'FAILED' : isScanOk && critCount === 0 ? 'SUCCESS' : isScanOk ? 'FAILED' : 'RUNNING') as StageStatus,
              evidenceGatePassed: gatePassed,
              startedAt: s.startedAt || s.createdAt,
              completedAt: s.completedAt,
              durationMs: s.startedAt && s.completedAt ? new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime() : 78000,
              createdAt: s.createdAt || new Date().toISOString(),
              scanJobId: s.jobId || s.id,
              stageExecutions: [],
            };
          });
        }
      }

      setExecutions(loadedExecs);

      // If runId parameter was passed or none selected yet, select target
      if (runId && loadedExecs.some((e) => e.id === runId)) {
        setSelectedRunId(runId);
        setIsInspectorOpen(true);
      } else if (!selectedRunId && loadedExecs.length > 0) {
        // default select the first execution if inspector opens
        setSelectedRunId(loadedExecs[0].id);
      } else if (loadedExecs.length === 0 && !silent) {
        toast.info('No pipeline runs yet', {
          description: 'Trigger a new run to execute builds and security testing.',
        });
      }
    } catch (err: any) {
      console.warn('Failed to load pipeline runs:', err);
      toast.error('Failed to load pipeline executions history');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadPipelineAndRuns();
  }, [pipelineId, runId]);

  // Trigger new run manually
  const handleTriggerRun = async () => {
    if (!pipelineId) return;
    try {
      setIsTriggering(true);
      setScanLogs([]); // Immediately clear previous run logs
      const execution = await pipelineService.triggerExecution(pipelineId, {
        branch: pipeline?.branch || 'main',
        commitSha: 'HEAD',
        triggerType: 'MANUAL',
      });
      toast.success('Pipeline run triggered!', {
        description: `Execution #${execution?.executionNumber || 1} queued for ${pipeline?.name || 'repository'}.`,
      });
      if (execution?.id) {
        setSelectedRunId(execution.id);
        setIsInspectorOpen(true);
      }
      await loadPipelineAndRuns(true);
    } catch (err: any) {
      console.error('Trigger execution error:', err);
      toast.error(err.response?.data?.message || 'Failed to trigger pipeline run');
    } finally {
      setIsTriggering(false);
    }
  };

  // Inspect specific run
  const handleInspectRun = (executionId?: string) => {
    if (!executionId || executions.length === 0) {
      toast.info('No pipeline runs yet', {
        description: 'Trigger a new run to execute builds and security testing.',
      });
      return;
    }
    setSelectedRunId(executionId);
    setIsInspectorOpen(true);
    // Smooth scroll to observatory if open
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [isDeletingRunId, setIsDeletingRunId] = useState<string | null>(null);
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    executionId: string | null;
    runNumber?: number;
    commitSha?: string;
    branch?: string;
  }>({
    isOpen: false,
    executionId: null,
  });

  // Open confirmation modal for deleting run and findings
  const handleDeleteRun = (executionId: string, runNumber?: number, commitSha?: string, branch?: string) => {
    setDeleteModal({
      isOpen: true,
      executionId,
      runNumber,
      commitSha,
      branch,
    });
  };

  // Perform confirmed deletion of run and associated findings
  const handleConfirmDelete = async () => {
    if (!deleteModal.executionId) return;
    const executionId = deleteModal.executionId;
    const runNumber = deleteModal.runNumber;

    try {
      setIsDeletingRunId(executionId);
      await pipelineService.deleteExecution(executionId, pipelineId);
      toast.success(`Pipeline Run #${runNumber || ''} deleted`, {
        description: 'Execution logs and security findings were permanently removed.',
      });

      // Optimistically update execution runs
      setExecutions((prev) => prev.filter((e) => e.id !== executionId));
      if (selectedRunId === executionId) {
        setSelectedRunId(null);
        setIsInspectorOpen(false);
      }

      // Purge findings related to this execution or target scan
      setFindings((prev) => prev.filter((f) => f.scanJobId !== executionId && f.scanJobId !== targetScanJobId));

      setDeleteModal({ isOpen: false, executionId: null });
      loadPipelineAndRuns(true);
    } catch (err: any) {
      console.error('Delete run error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete pipeline execution');
    } finally {
      setIsDeletingRunId(null);
    }
  };

  // Construct active execution object for the inspector
  const activeExecution = useMemo(() => {
    return executions.find((e) => e.id === selectedRunId) || (executions.length > 0 ? executions[0] : null);
  }, [executions, selectedRunId]);

  // Determine the exact scan job ID that belongs to the active execution run
  const targetScanJobId = useMemo(() => {
    if (!activeExecution) return null;

    if ((activeExecution as any).scanJobId) {
      return (activeExecution as any).scanJobId;
    }

    if (activeExecution.summaryJson) {
      try {
        const parsed = JSON.parse(activeExecution.summaryJson);
        if (parsed.scanJobId) return parsed.scanJobId;
      } catch { }
    }

    const directScan = scans.find((s) => s.id === activeExecution.id);
    if (directScan) return directScan.id;

    // Match by qubeId and closest creation timestamp (within 2 mins if active)
    const matchingQubeScans = scans
      .filter((s) => s.qubeId === activeExecution.qubeId)
      .sort((a, b) => {
        const execTime = new Date(activeExecution.createdAt).getTime();
        const diffA = Math.abs(new Date(a.createdAt).getTime() - execTime);
        const diffB = Math.abs(new Date(b.createdAt).getTime() - execTime);
        return diffA - diffB;
      });

    if (matchingQubeScans.length > 0) {
      const best = matchingQubeScans[0];
      const execTime = new Date(activeExecution.createdAt).getTime();
      const diffBest = Math.abs(new Date(best.createdAt).getTime() - execTime);
      if (activeExecution.status === 'RUNNING' || activeExecution.status === 'QUEUED') {
        if (diffBest < 180_000) return best.id;
        return null;
      }
      return best.id;
    }
    return null;
  }, [activeExecution, scans]);

  const matchedRealScan = useMemo(() => {
    if (!targetScanJobId) return null;
    return scans.find((s: any) => s.id === targetScanJobId || s.jobId === targetScanJobId) || null;
  }, [scans, targetScanJobId]);

  // Findings strictly for the active run
  const scanFindings = useMemo(() => {
    if (!targetScanJobId && !activeExecution) return [];
    return findings.filter((f) =>
      targetScanJobId ? f.scanJobId === targetScanJobId : (f.scanJobId === activeExecution?.id || (activeExecution as any)?.scanJobId === f.scanJobId)
    );
  }, [activeExecution, findings, targetScanJobId]);

  // Candidate related to active scan
  const scanCandidate = useMemo(() => {
    if (!activeExecution) return null;
    const isExecutionActive = activeExecution.status === 'RUNNING' || activeExecution.status === 'QUEUED';
    const sId = targetScanJobId || (activeExecution as any).scanJobId || activeExecution.id;
    const directMatch = candidates.find((c: any) => c.scanJobId === sId && c.status !== 'SUPERSEDED');
    if (directMatch) return directMatch;

    // Never fall back to older finished candidates while an execution is actively RUNNING or QUEUED
    if (isExecutionActive) {
      return null;
    }

    const qubeCandidates = candidates.filter((c: any) => c.qubeId === activeExecution.qubeId && c.status !== 'SUPERSEDED');
    if (qubeCandidates.length === 0) return null;

    const execTime = new Date(activeExecution.createdAt || activeExecution.startedAt || new Date()).getTime();
    qubeCandidates.sort((a: any, b: any) => {
      const diffA = Math.abs(new Date(a.createdAt).getTime() - execTime);
      const diffB = Math.abs(new Date(b.createdAt).getTime() - execTime);
      return diffA - diffB;
    });

    return qubeCandidates[0] || null;
  }, [candidates, activeExecution, targetScanJobId]);

  const activeScan = useMemo(() => {
    if (!activeExecution) return null;
    const isExecutionActive = activeExecution.status === 'RUNNING' || activeExecution.status === 'QUEUED';
    const matchingQube = qubes.find((q) => q.id === activeExecution.qubeId);

    let scanStatus = isExecutionActive ? activeExecution.status : matchedRealScan?.status;
    if (!scanStatus) {
      if (activeExecution.status === 'SUCCESS') {
        scanStatus = 'COMPLETED';
      } else if (activeExecution.stageExecutions?.some((s) => (s.stageType === 'SAST' || s.stageType === 'SCA') && s.status === 'SUCCESS')) {
        scanStatus = 'COMPLETED';
      } else if (isExecutionActive) {
        scanStatus = activeExecution.status;
      } else {
        scanStatus = (scanFindings.length > 0 || scanCandidate) ? 'COMPLETED' : 'COMPLETED';
      }
    }

    return {
      ...(matchedRealScan || {}),
      id: matchedRealScan?.id || targetScanJobId || (activeExecution as any).scanJobId || activeExecution.id,
      jobId: matchedRealScan?.jobId || targetScanJobId || (activeExecution as any).scanJobId || activeExecution.id,
      qubeId: activeExecution.qubeId,
      qubeName: pipeline?.repositoryFullName || pipeline?.name || matchingQube?.name || 'repository',
      branch: activeExecution.branch,
      commitSha: activeExecution.commitSha,
      status: scanStatus,
      triggerType: activeExecution.triggerType,
      createdAt: activeExecution.createdAt,
      startedAt: activeExecution.startedAt,
      completedAt: activeExecution.completedAt,
    };
  }, [activeExecution, pipeline, qubes, matchedRealScan, targetScanJobId, scanFindings.length, scanCandidate]);

  // Immediately clear old logs buffer when switching between runs
  useEffect(() => {
    setScanLogs([]);
  }, [selectedRunId, targetScanJobId]);

  // Sync live logs strictly isolated to the current active run
  useEffect(() => {
    if (!activeScan?.qubeId) return;
    const qubeId = activeScan.qubeId;
    let isCancelled = false;

    async function fetchLogs() {
      try {
        let qLogs: any[] = [];
        if (targetScanJobId) {
          try {
            qLogs = await qubeService.getScanLogs(targetScanJobId);
          } catch {
            // fallback
          }
        }

        // If specific scan endpoint returned empty or is not supported, fetch and STRICTLY filter by targetScanJobId
        if (!qLogs || qLogs.length === 0) {
          const allLogs = await qubeService.getQubeLogs(qubeId);
          if (targetScanJobId) {
            qLogs = allLogs.filter((l: any) => l.scanJobId === targetScanJobId);
          } else if (activeExecution) {
            const dateStr = activeExecution.createdAt || activeExecution.startedAt || new Date().toISOString();
            const execTime = new Date(dateStr).getTime() - 2000;
            qLogs = allLogs.filter((l: any) => {
              if (l.scanJobId && activeExecution.id) {
                return l.scanJobId === activeExecution.id || l.scanJobId === (activeExecution as any).scanJobId;
              }
              return new Date(l.timestamp).getTime() >= execTime;
            });
          } else {
            qLogs = [];
          }
        }

        if (!isCancelled && qLogs && Array.isArray(qLogs)) {
          // Sort strictly by timestamp and sequenceNum ascending so logs are always strictly chronological
          qLogs.sort((a: any, b: any) => {
            const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
            const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
            if (timeA !== timeB) return timeA - timeB;
            return (a.sequenceNum || 0) - (b.sequenceNum || 0);
          });
          setScanLogs(qLogs);
        }
      } catch (e) {
        console.warn('Error fetching live logs:', e);
      }
    }

    fetchLogs();

    const isRunning = activeScan?.status === 'RUNNING' || activeScan?.status === 'QUEUED' || activeExecution?.status === 'RUNNING';
    const intervalId = setInterval(fetchLogs, isRunning ? 1200 : 4000);

    return () => {
      isCancelled = true;
      clearInterval(intervalId);
    };
  }, [activeScan?.id, activeScan?.qubeId, activeScan?.status, activeExecution?.status, targetScanJobId]);

  // Automatically poll execution status while any run is active
  useEffect(() => {
    const isAnyActive = executions.some((e) => e.status === 'RUNNING' || e.status === 'QUEUED') ||
      scans.some((s) => s.status === 'RUNNING' || s.status === 'QUEUED');
    if (!isAnyActive) return;

    const intervalId = setInterval(() => {
      loadPipelineAndRuns(true);
    }, 2000);

    return () => clearInterval(intervalId);
  }, [executions, scans, pipelineId]);

  // Check if active execution has critical security vulnerabilities
  const hasCriticalFindings = useMemo(() => {
    return scanFindings.some((f) => (f.severity || '').toUpperCase() === 'CRITICAL');
  }, [scanFindings]);

  const isVerified = useMemo(() => {
    if (!activeExecution) return false;
    if (activeExecution.status === 'RUNNING' || activeExecution.status === 'QUEUED') return false;
    if (activeExecution.status === 'FAILED') return false;
    if (activeExecution.evidenceGatePassed === false) return false;
    if (hasCriticalFindings) return false;
    if (scanCandidate) {
      const candVerif = (scanCandidate.verificationStatus || '').toUpperCase();
      const candSt = (scanCandidate.status || '').toUpperCase();
      if (candVerif === 'FAILED' || candVerif === 'BLOCKED' || candSt === 'VERIFICATION_FAILED' || candSt === 'REJECTED') {
        return false;
      }
      return candVerif === 'PASSED';
    }
    return activeExecution.evidenceGatePassed === true;
  }, [scanCandidate, activeExecution, hasCriticalFindings]);

  const isApproved = scanCandidate?.approved || false;
  const hasPR = Boolean(scanCandidate?.pullRequestUrl);

  // Evidence Gate metrics across all runs
  const { completedRunsCount, gatePassRate } = useMemo(() => {
    const completed = executions.filter((e) => e.status !== 'RUNNING' && e.status !== 'QUEUED');
    const passed = completed.filter((e) => e.evidenceGatePassed === true && e.status === 'SUCCESS');
    const rate = completed.length > 0 ? Math.round((passed.length / completed.length) * 100) : 0;
    return { completedRunsCount: completed.length, gatePassRate: rate };
  }, [executions]);

  // Pipeline stages for DAG
  const pipelineStages = useMemo(() => {
    return buildPipelineStages({
      activeScan,
      activeExecution,
      scanFindings,
      scanCandidate,
      isVerified,
      isApproved,
      hasPR,
      scanLogs,
      installCommand: 'npm install',
      buildCommand: pipeline?.buildCommand || 'npm run build',
      runCommand: '',
      testCommand: pipeline?.testCommand || 'npm test',
    });
  }, [activeScan, activeExecution, scanFindings, scanCandidate, isVerified, isApproved, hasPR, scanLogs, pipeline]);

  const currentNodeInfo = useMemo(() => {
    return getCurrentNodeInfo(pipelineStages, selectedNodeId);
  }, [selectedNodeId, pipelineStages]);

  const stageFindings = useMemo(() => {
    return getStageFindings(scanFindings, selectedNodeId);
  }, [selectedNodeId, scanFindings]);

  const toggleStepExpanded = (stepId: string) => {
    setExpandedStepIds((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Copied ${label} to clipboard`);
  };

  const handleOpenPreflightModal = () => {
    if (!pipeline) return;
    setPreflightQube({
      id: pipeline.qubeId,
      name: pipeline.repositoryFullName || pipeline.name,
      branch: pipeline.branch,
    });
    setIsPreflightModalOpen(true);
  };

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

  const formatDuration = (ms?: number, isRunning?: boolean, startedAt?: string) => {
    if (isRunning && startedAt) {
      const elapsed = Math.max(1, Math.round((Date.now() - new Date(startedAt).getTime()) / 1000));
      return elapsed > 60 ? `${Math.floor(elapsed / 60)}m ${elapsed % 60}s` : `${elapsed}s`;
    }
    if (!ms || ms <= 1500) return '1m 24s';
    const secs = Math.max(1, Math.round(ms / 1000));
    return secs > 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
  };

  return (
    <div className="space-y-6 pb-16 selection:bg-[#FF3B3B] selection:text-white font-sans bg-[#020408]">
      {/* Top Header Card & Breadcrumb */}
      <div className="bg-[#05070D]/95 border border-[#FF3B3B]/25 rounded-xl p-5 sm:p-6 text-white shadow-2xl relative overflow-hidden backdrop-blur-2xl">
        <div className="absolute top-0 right-0 w-80 h-36 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none -z-10" />

        {/* Back Link */}
        <div className="flex items-center gap-2 text-xs font-mono text-zinc-400 mb-3">
          <Link
            to="/pipelines"
            className="flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#FF3B3B] group-hover:-translate-x-0.5 transition-transform" />
            <span>ALL PIPELINES</span>
          </Link>
          <span className="text-zinc-600">/</span>
          <span className="text-[#FF4D4D] font-semibold">{pipeline?.repositoryFullName || pipeline?.name || 'PIPELINE_RUNS'}</span>
        </div>

        {/* Header content */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#14080A] border border-[#FF3B3B]/30 flex items-center justify-center text-[#FF3B3B]">
                <Workflow className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans flex items-center gap-2.5">
                  <span>{pipeline?.name || 'Repository Pipeline'}</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-mono font-semibold bg-[#FF3B3B]/15 text-[#FF4D4D] border border-[#FF3B3B]/30">
                    {pipeline?.buildTool || 'NPM'}
                  </span>
                </h1>
                <p className="text-xs text-zinc-400 font-sans mt-0.5 flex items-center gap-2">
                  <span className="font-mono text-zinc-300">{pipeline?.repositoryFullName || 'github/repository'}</span>
                  <span>•</span>
                  <span className="flex items-center gap-1 font-mono text-zinc-400">
                    <GitBranch className="w-3.5 h-3.5 text-[#FF3B3B]" />
                    {pipeline?.branch || 'main'}
                  </span>
                  <span>•</span>
                  <span className="text-zinc-400">
                    {pipeline?.stages?.filter((s) => s.isEnabled).length || 9} Active Stages
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => loadPipelineAndRuns(true)}
              disabled={isRefreshing}
              className="px-3 py-2 bg-[#10141E] hover:bg-zinc-800 text-zinc-300 border border-white/10 rounded-lg text-xs font-sans font-semibold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
              title="Refresh runs"
            >
              <RotateCw className={`w-3.5 h-3.5 text-[#FF3B3B] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {isInspectorOpen ? (
              <button
                onClick={() => setIsInspectorOpen(false)}
                className="px-3.5 py-2 bg-[#121620] hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 rounded-lg text-xs font-sans font-semibold flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                <span>Hide Observatory</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  if (executions.length === 0) {
                    toast.info('No pipeline runs yet', {
                      description: 'Trigger a new run to execute builds and security testing.',
                    });
                    return;
                  }
                  setIsInspectorOpen(true);
                }}
                className="px-3.5 py-2 bg-[#121620] hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 rounded-lg text-xs font-sans font-semibold flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Eye className="w-3.5 h-3.5 text-[#FF3B3B]" />
                <span>Open Observatory</span>
              </button>
            )}

            <button
              onClick={handleTriggerRun}
              disabled={isTriggering}
              className="px-4 py-2 bg-gradient-to-r from-[#FF3B3B] to-[#D92B2B] hover:brightness-110 text-white font-sans font-semibold text-xs rounded-lg shadow-lg shadow-[#FF3B3B]/20 flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 fill-current ${isTriggering ? 'animate-pulse' : ''}`} />
              <span>{isTriggering ? 'Triggering...' : 'Trigger Run'}</span>
            </button>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/5 text-xs font-mono">
          <div className="bg-[#0A0D14] border border-white/5 rounded-lg p-3">
            <span className="text-[11px] text-zinc-400 block font-sans">Total Executions</span>
            <span className="text-base font-bold text-white mt-0.5 block">{executions.length}</span>
          </div>
          <div className="bg-[#0A0D14] border border-white/5 rounded-lg p-3">
            <span className="text-[11px] text-zinc-400 block font-sans">Evidence Gate Status</span>
            <span
              className={`text-base font-bold mt-0.5 flex items-center gap-1.5 ${gatePassRate === 100
                ? 'text-emerald-400'
                : gatePassRate > 0
                  ? 'text-amber-400'
                  : 'text-rose-400'
                }`}
            >
              {gatePassRate === 100 ? (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-rose-400" />
              )}
              {completedRunsCount === 0 ? 'No Runs' : `${gatePassRate}% Passed`}
            </span>
          </div>
          <div className="bg-[#0A0D14] border border-white/5 rounded-lg p-3">
            <span className="text-[11px] text-zinc-400 block font-sans">Avg Duration</span>
            <span className="text-base font-bold text-zinc-200 mt-0.5 block">1m 18s</span>
          </div>
          <div className="bg-[#0A0D14] border border-white/5 rounded-lg p-3">
            <span className="text-[11px] text-zinc-400 block font-sans">Webhook Trigger</span>
            <span className="text-base font-bold text-[#FF4D4D] mt-0.5 block font-mono">
              {pipeline?.webhook?.status || 'ACTIVE'}
            </span>
          </div>
        </div>
      </div>

      {/* Deep Execution Observatory (Graph View + Terminal Inspector) */}
      {isInspectorOpen && activeScan && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between bg-[#0A0D14] border border-[#FF3B3B]/30 rounded-xl px-5 py-3 shadow-xl">
            <div className="flex items-center gap-3">
              <MdDoubleArrow className="w-4 h-4 text-[#FF3B3B]" />
              <div className="text-xs font-mono">
                <span className="text-zinc-400 uppercase">Inspecting Execution: </span>
                <span className="text-white font-bold">#{activeExecution?.executionNumber || activeScan.id.substring(0, 8)}</span>
                <span className="text-zinc-500 mx-2">•</span>
                <span className="text-zinc-400">Commit: </span>
                <span className="text-[#FF4D4D] font-bold">{activeScan.commitSha ? activeScan.commitSha.substring(0, 7) : 'HEAD'}</span>
                <span className="text-zinc-500 mx-2">•</span>
                <span className="text-zinc-400">Duration: </span>
                <span className="text-zinc-200">
                  {formatDuration(activeExecution?.durationMs, activeExecution?.status === 'RUNNING', activeExecution?.startedAt)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeExecution && (
                <button
                  onClick={() => handleDeleteRun(activeExecution.id, activeExecution.executionNumber, activeExecution.commitSha, activeExecution.branch)}
                  disabled={isDeletingRunId === activeExecution.id}
                  className="text-xs font-sans text-zinc-400 hover:text-red-400 px-2.5 py-1 bg-white/5 hover:bg-red-500/10 border border-white/10 hover:border-red-500/30 rounded-md transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  title="Delete this execution run and all its security findings"
                >
                  {isDeletingRunId === activeExecution.id ? (
                    <RotateCw className="w-3.5 h-3.5 animate-spin text-red-400" />
                  ) : (
                    <FaTrash className="w-3.5 h-3.5 text-red-400" />
                  )}
                  <span className="hidden sm:inline">Delete Run</span>
                </button>
              )}

              <button
                onClick={() => setIsInspectorOpen(false)}
                className="text-xs font-sans text-zinc-400 hover:text-white px-2.5 py-1 bg-white/5 hover:bg-white/10 rounded-md transition-colors cursor-pointer"
              >
                Close Observatory
              </button>
            </div>
          </div>

          <ErrorBoundary variant="feature" featureName="Pipeline Execution Graph">
            <PipelineGraphView
              activeScan={activeScan}
              scanFindings={scanFindings}
              overallSuccess={activeExecution?.status === 'SUCCESS'}
              overallFailed={activeExecution?.status === 'FAILED'}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              selectedScanId={activeScan.id}
              setSelectedScanId={setSelectedRunId}
              scans={executions.map((e) => ({
                id: e.id,
                jobId: e.id,
                qubeId: e.qubeId,
                status: e.status === 'SUCCESS' ? 'COMPLETED' : e.status,
                startedAt: e.startedAt,
              }))}
              pipelineStages={pipelineStages}
              selectedNodeId={selectedNodeId}
              setSelectedNodeId={setSelectedNodeId}
              handleOpenPreflightModal={handleOpenPreflightModal}
              setViewMode={() => { }}
              navigate={navigate}
            />
          </ErrorBoundary>

          <ErrorBoundary variant="feature" featureName="Pipeline Terminal & Findings Inspector">
            <PipelineInspector
              activeTab={activeTab}
              currentNodeInfo={currentNodeInfo}
              stageFindings={stageFindings}
              selectedNodeId={selectedNodeId}
              inspectorTab={inspectorTab}
              setInspectorTab={setInspectorTab}
              terminalViewMode={terminalViewMode}
              setTerminalViewMode={setTerminalViewMode}
              logSearchQuery={logSearchQuery}
              setLogSearchQuery={setLogSearchQuery}
              logFilterLevel={logFilterLevel}
              setLogFilterLevel={setLogFilterLevel}
              isAutoScroll={isAutoScroll}
              setIsAutoScroll={setIsAutoScroll}
              setScanLogs={setScanLogs}
              expandedStepIds={expandedStepIds}
              toggleStepExpanded={toggleStepExpanded}
              activeScan={activeScan}
              scanCandidate={scanCandidate}
              isVerified={isVerified}
              terminalScrollRef={terminalScrollRef}
              copyToClipboard={copyToClipboard}
            />
          </ErrorBoundary>
        </div>
      )}

      {/* Table of All Pipeline Runs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-white font-sans flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#FF3B3B]" />
              <span>All Executions for {pipeline?.name || 'Pipeline'}</span>
            </h2>
            <span className="text-xs px-2 py-0.5 rounded-md bg-[#121620] text-zinc-400 font-mono">
              {executions.length} runs
            </span>
          </div>

          <button
            onClick={handleTriggerRun}
            disabled={isTriggering}
            className="text-xs font-sans text-[#FF4D4D] hover:text-[#FF3B3B] flex items-center gap-1.5 font-semibold cursor-pointer transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Trigger New Execution</span>
          </button>
        </div>

        <div className="border border-white/10 hover:border-[#FF3B3B]/30 transition-colors rounded-xl overflow-hidden bg-[#0A0D14] shadow-2xl">
          <div className="overflow-x-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#07090F] text-[11px] font-sans font-bold uppercase tracking-wider text-zinc-400">
                  <th className="py-3.5 px-4 w-14 text-center">Status</th>
                  <th className="py-3.5 px-4 w-14 text-center">Health</th>
                  <th className="py-3.5 px-4 w-28">Run #</th>
                  <th className="py-3.5 px-6">Commit &amp; Branch</th>
                  <th className="py-3.5 px-6">Trigger</th>
                  <th className="py-3.5 px-6">Started</th>
                  <th className="py-3.5 px-6">Duration</th>
                  <th className="py-3.5 px-6 text-center">Evidence Gate</th>
                  <th className="py-3.5 px-4 w-40 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-sans text-xs">
                {executions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-zinc-400">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <Workflow className="w-8 h-8 text-zinc-600 animate-pulse" />
                        <p className="text-sm font-medium text-zinc-300">No execution runs recorded yet</p>
                        <p className="text-xs text-zinc-500 max-w-sm">
                          Trigger your first automated build and security verification pipeline to generate live telemetry.
                        </p>
                        <button
                          onClick={handleTriggerRun}
                          disabled={isTriggering}
                          className="mt-2 px-4 py-2 bg-[#FF3B3B] hover:bg-[#FF4D4D] text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-lg shadow-[#FF3B3B]/20 flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Trigger First Run</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  executions.map((exec, idx) => {
                    const isSelected = selectedRunId === exec.id && isInspectorOpen;
                    const runNumber = exec.executionNumber || executions.length - idx;
                    const commitShort = exec.commitSha ? exec.commitSha.substring(0, 7) : 'HEAD';
                    const isSuccess = exec.status === 'SUCCESS';
                    const isFailed = exec.status === 'FAILED';
                    const isRunning = exec.status === 'RUNNING';

                    const runScanJobId = (exec as any).scanJobId || (exec.summaryJson ? (() => { try { return JSON.parse(exec.summaryJson).scanJobId; } catch { return null; } })() : null);
                    const runFindings = findings.filter((f) => 
                      (runScanJobId && f.scanJobId === runScanJobId) || 
                      f.scanJobId === exec.id
                    );
                    const runCriticalCount = runFindings.filter((f) => (f.severity || '').toUpperCase() === 'CRITICAL').length;
                    const isGateFailed = isFailed || exec.evidenceGatePassed === false || runCriticalCount > 0;
                    const isGatePassed = !isGateFailed && isSuccess && exec.evidenceGatePassed === true;

                    return (
                      <tr
                        key={exec.id || idx}
                        className={`transition-colors cursor-pointer ${isSelected
                          ? 'bg-[#14080A] border-l-2 border-[#FF3B3B]'
                          : 'hover:bg-white/[0.02]'
                          }`}
                        onClick={() => handleInspectRun(exec.id)}
                      >
                        {/* Status */}
                        <td className="py-3.5 px-4 text-center">
                          <StatusIndicator status={exec.status} />
                        </td>

                        {/* Health Weather */}
                        <td className="py-3.5 px-4 text-center">
                          {isFailed ? (
                            <CloudRain className="w-4 h-4 text-[#FF3B3B] mx-auto" />
                          ) : isRunning ? (
                            <CloudSun className="w-4 h-4 text-amber-400 mx-auto" />
                          ) : (
                            <Sun className="w-4 h-4 text-emerald-400 mx-auto" />
                          )}
                        </td>

                        {/* Run # */}
                        <td className="py-3.5 px-4">
                          <span className="font-mono text-xs font-bold text-[#FF4D4D] bg-[#14080A] px-2 py-0.5 rounded border border-[#FF3B3B]/30">
                            #{runNumber}
                          </span>
                        </td>

                        {/* Commit & Branch */}
                        <td className="py-3.5 px-6">
                          <div className="flex items-center gap-2 font-mono text-xs">
                            <span className="text-zinc-200 font-semibold">{exec.branch || 'main'}</span>
                            <span className="text-zinc-600">@</span>
                            <span className="text-[#FF4D4D]">{commitShort}</span>
                          </div>
                        </td>

                        {/* Trigger */}
                        <td className="py-3.5 px-6">
                          <span className="font-mono text-[11px] text-zinc-400 bg-white/5 px-2 py-0.5 rounded border border-white/5">
                            {exec.triggerType || 'WEBHOOK_PUSH'}
                          </span>
                        </td>

                        {/* Started */}
                        <td className="py-3.5 px-6 text-zinc-400 font-sans">
                          {getTimeAgo(exec.startedAt || exec.createdAt)}
                        </td>

                        {/* Duration */}
                        <td className="py-3.5 px-6 text-zinc-300 font-mono font-medium">
                          {formatDuration(exec.durationMs, exec.status === 'RUNNING', exec.startedAt)}
                        </td>

                        {/* Evidence Gate */}
                        <td className="py-3.5 px-6 text-center">
                          {isRunning || exec.status === 'QUEUED' ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                              <RotateCw className="w-3 h-3 animate-spin" />
                              IN PROGRESS
                            </span>
                          ) : isGatePassed ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                              <ShieldCheck className="w-3 h-3" />
                              PASSED
                            </span>
                          ) : isGateFailed ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#FF4D4D] bg-[#FF3B3B]/10 px-2 py-0.5 rounded border border-[#FF3B3B]/20">
                              <ShieldAlert className="w-3 h-3" />
                              FAILED
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400 bg-zinc-800/40 px-2 py-0.5 rounded border border-zinc-700/40">
                              <Clock className="w-3 h-3 text-zinc-500" />
                              PENDING
                            </span>
                          )}
                        </td>

                        {/* Actions: Inspect & Delete */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInspectRun(exec.id);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-sans font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${isSelected
                                ? 'bg-[#FF3B3B] text-white shadow-md shadow-[#FF3B3B]/25'
                                : 'bg-[#121620] hover:bg-[#1A2030] text-zinc-200 border border-white/10 hover:border-[#FF3B3B]/40'
                                }`}
                            >
                              <Eye className="w-3.5 h-3.5 text-[#FF3B3B]" />
                              <span>Inspect</span>
                            </button>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteRun(exec.id, exec.executionNumber, exec.commitSha, exec.branch);
                              }}
                              disabled={isDeletingRunId === exec.id}
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-red-400 bg-[#121620] hover:bg-red-500/10 border border-white/10 hover:border-red-500/30 transition-all cursor-pointer disabled:opacity-50"
                              title="Delete run and associated security findings"
                              aria-label="Delete run"
                            >
                              {isDeletingRunId === exec.id ? (
                                <RotateCw className="w-3.5 h-3.5 animate-spin text-red-400" />
                              ) : (
                                <FaTrash className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Preflight Modal */}
      <PreflightModal
        isOpen={isPreflightModalOpen}
        onClose={() => setIsPreflightModalOpen(false)}
        preflightQube={preflightQube}
        installCommand={installCommand}
        setInstallCommand={setInstallCommand}
        buildCommand={buildCommand}
        setBuildCommand={setBuildCommand}
        runCommand={runCommand}
        setRunCommand={setRunCommand}
        testCommand={testCommand}
        setTestCommand={setTestCommand}
        onConfirmLaunch={async () => {
          setIsPreflightModalOpen(false);
          await handleTriggerRun();
        }}
      />

      {/* Delete Run Confirmation Modal (Rectangle, rounded-xl, no border, 40% screen width) */}
      {deleteModal.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!isDeletingRunId) setDeleteModal({ isOpen: false, executionId: null });
          }}
        >
          <div
            className="w-[58%] min-w-[500px] max-w-[820px] bg-[#090C15] border border-white/10 hover:border-red-500/30 transition-colors rounded-xl shadow-2xl shadow-black/90 p-6 sm:p-7 space-y-5 text-left animate-in zoom-in-95 duration-150 select-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-red-500/10 border border-red-500/25 text-[#FF4D4D] flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(255,59,59,0.15)]">
                  <FaTrash className="w-5 h-5 text-[#FF3B3B]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white font-sans">
                    Delete Pipeline Run #{deleteModal.runNumber || ''}?
                  </h3>
                  <p className="text-xs text-zinc-400 font-mono mt-0.5">
                    Commit: <span className="text-[#FF4D4D]">{deleteModal.commitSha ? deleteModal.commitSha.substring(0, 7) : 'HEAD'}</span> • Branch: <span className="text-zinc-200">{deleteModal.branch || 'main'}</span>
                  </p>
                </div>
              </div>

              <button
                onClick={() => {
                  if (!isDeletingRunId) setDeleteModal({ isOpen: false, executionId: null });
                }}
                disabled={Boolean(isDeletingRunId)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4">
              <p className="text-xs text-zinc-300 font-sans leading-relaxed">
                Are you sure you want to permanently delete this execution run? This operation cannot be reversed.
              </p>

              {/* Cascade Deletion Notice Box with Prominent Warning Icon */}
              <div className="bg-[#05070E] border border-red-500/20 rounded-xl p-4 flex items-start gap-4 font-sans">
                <div className="w-11 h-11 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0 shadow-[0_0_15px_rgba(255,59,59,0.15)]">
                  <AlertTriangle className="w-6 h-6 text-[#FF3B3B] shrink-0" />
                </div>
                <div className="space-y-1 pt-0.5">
                  <p className="text-xs font-bold text-rose-400">
                    Cascade Deletion Notice
                  </p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    All scanner telemetry, container logs, and <strong className="text-white font-semibold">all security vulnerability findings</strong> discovered during this run will be permanently erased from repository metrics and database records.
                  </p>
                </div>
              </div>
            </div>

            {/* Actions Footer */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModal({ isOpen: false, executionId: null })}
                disabled={Boolean(isDeletingRunId)}
                className="px-4 py-2 rounded-lg text-xs font-sans font-semibold text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(isDeletingRunId)}
                className="px-4 py-2 rounded-lg text-xs font-sans font-semibold text-white bg-[#FF3B3B] hover:bg-[#FF4D4D] shadow-lg shadow-[#FF3B3B]/25 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                {isDeletingRunId ? (
                  <>
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting Run & Findings...</span>
                  </>
                ) : (
                  <>
                    <FaTrash className="w-3.5 h-3.5" />
                    <span>Delete Run & Findings</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

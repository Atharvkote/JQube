// JQube — Scan Qube (Enterprise DevSecOps Live Pipeline & AI Security Telemetry)

import { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { SiWpengine } from "react-icons/si";
import { ImCross } from "react-icons/im";
import { MdOutlineDone } from "react-icons/md";
import {
  ArrowLeft,
  CheckCircle2,
  Terminal,
  ShieldAlert,
  Loader2,
  GitBranch,
  GitCommit,
  Server,
  Code2,
  ShieldCheck,
  AlertCircle,
  Key,
  FileText,
  RefreshCw,
  Play,
  Pause,
  Copy,
  Download,
  Search,
  Filter,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Bot,
  ExternalLink,
  Layers,
  Activity,
  Check,
  Zap,
  AlertTriangle,
  Radio,
  Clock,
  Trash2,
} from 'lucide-react';
import { Qube } from '@/types';
import { qubeService } from '@/services/qube-service';
import { toast } from 'sonner';
import { SiVultr } from 'react-icons/si';
import { FaDocker, FaGithub, FaTerminal, FaTrash } from 'react-icons/fa';

type ScanStage =
  | 'QUEUED'
  | 'INITIALIZING'
  | 'PREPARING_WORKSPACE'
  | 'SEMGREP_SCAN'
  | 'GITLEAKS_SCAN'
  | 'TRIVY_SCAN'
  | 'COMPLETED'
  | 'FAILED';

type ToolStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'TIMED_OUT';

interface FindingItem {
  id?: string;
  scanner: string;
  ruleId: string;
  title: string;
  description: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  filePath: string;
  lineStart?: number;
  lineEnd?: number;
  cve?: string;
}

interface PipelineStep {
  id: ScanStage;
  label: string;
  sublabel: string;
  engine: string;
  icon: React.ElementType;
}

const PIPELINE_STAGES: PipelineStep[] = [
  {
    id: 'INITIALIZING',
    label: 'Pipeline Bootstrap',
    sublabel: 'Agent container orchestration & auth',
    engine: 'DOCKER / CORE',
    icon: Server,
  },
  {
    id: 'PREPARING_WORKSPACE',
    label: 'Workspace Checkout',
    sublabel: 'Git head tree & sparse commit clone',
    engine: 'GIT V2.4',
    icon: GitBranch,
  },
  {
    id: 'SEMGREP_SCAN',
    label: 'Semgrep SAST Analysis',
    sublabel: 'AST pattern matching & taint flow analysis',
    engine: 'SEMGREP OSS',
    icon: Code2,
  },
  {
    id: 'GITLEAKS_SCAN',
    label: 'Gitleaks Secrets Scan',
    sublabel: 'Entropy evaluation & secret token detection',
    engine: 'GITLEAKS V8',
    icon: Key,
  },
  {
    id: 'TRIVY_SCAN',
    label: 'Trivy SCA & Misconfig',
    sublabel: 'SBOM dependency vulnerability & CVE database',
    engine: 'TRIVY AQUA',
    icon: ShieldCheck,
  },
];

export default function ScanQube() {
  const location = useLocation();
  const navigate = useNavigate();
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
  const [isCopied, setIsCopied] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);

  const [toolStatuses, setToolStatuses] = useState<Record<string, ToolStatus>>({
    SEMGREP: 'PENDING',
    GITLEAKS: 'PENDING',
    TRIVY: 'PENDING',
  });

  const [severityCounts, setSeverityCounts] = useState({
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
          // If no qube was provided via location.state, select from route param or fallback to first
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
      let detail = null;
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

    const baseUrl = import.meta.env.VITE_SEVER_URL;
    const sseUrl = `${baseUrl}/scans/stream/${qubeId}`;

    const eventSource = new EventSource(sseUrl);
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      const data = event.data;
      setLogs((prev) => [...prev, data]);

      // Telemetry stage progression mapping
      if (data.includes('WORKSPACE_READY') || data.includes('Workspace checked out')) {
        setCurrentStage('PREPARING_WORKSPACE');
        // Extract real commit SHA if available in workspace ready log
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
      // Clean reload of scan details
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
      // 1. Fetch latest scan
      await loadScanDetails();

      // 2. Load historical logs
      try {
        const pastLogs = await qubeService.getQubeLogs(selectedQube.id);
        if (pastLogs && pastLogs.length > 0 && isMounted) {
          setLogs(pastLogs.map((l: any) => `[${l.source || 'SCANNER'}] ${l.message}`));
        }
      } catch (_) { }

      // 3. Connect live stream if scan is active or start new if requested from nav state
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
    setIsCopied(true);
    toast.success(`Copied ${logs.length} terminal log lines to clipboard`);
    setTimeout(() => setIsCopied(null as any), 2000);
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

  return (
    <div className="min-h-[calc(100vh-4rem)] text-white flex flex-col space-y-5 p-3 sm:p-5 lg:p-7 relative overflow-hidden selection:bg-[#FF3B3B] selection:text-white">
      {/* Background Animated Gradient Mesh Glows (matching Webhook Logs & Auth) */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-[#FF3B3B]/[0.03] rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="absolute bottom-10 left-10 w-[450px] h-[450px] bg-red-600/[0.02] rounded-full blur-[130px] pointer-events-none -z-10" />
      <div className="absolute inset-0 bg-[radial-gradient(#FF3B3B_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.025] pointer-events-none -z-10" />

      {/* ── 1. TOP HEADER & QUBE SWITCHER ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-1 border-b border-white/[0.06]">
        <div className="flex items-start sm:items-center gap-3.5">
          <button
            onClick={() => navigate('/manage-qube')}
            className="p-2 rounded-xl bg-[#121620]/80 border border-white/[0.08] hover:border-[#FF3B3B]/40 hover:bg-[#FF3B3B]/10 text-zinc-400 hover:text-white transition-all shadow-sm shrink-0"
            title="Return to Manage Qubes"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#FF3B3B]/10 text-[#FF3B3B] border border-[#FF3B3B]/25 shadow-[0_0_12px_rgba(255,59,59,0.15)]">
                <Radio className="w-2.5 h-2.5 animate-pulse" />
                SECURITY HUD
              </span>

              {/* Qube Selector Switcher Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setIsQubeDropdownOpen(!isQubeDropdownOpen)}
                  className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#121620] border border-white/[0.1] hover:border-[#FF3B3B]/40 text-xs font-mono font-semibold text-white transition-all shadow-sm cursor-pointer"
                >
                  <SiVultr className="w-3.5 h-3.5 text-[#FF3B3B]" />
                  <span className="font-bold text-white">
                    {selectedQube ? selectedQube.qubeName : 'Select Qube'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                </button>

                <AnimatePresence>
                  {isQubeDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      className="absolute top-full left-0 mt-1.5 w-64 max-h-60 overflow-y-auto rounded-xl bg-[#0D1017] border border-white/[0.12] p-1.5 shadow-2xl z-50 backdrop-blur-xl"
                    >
                      <div className="px-2.5 py-1 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                        Select Target Qube
                      </div>
                      {qubes.map((q) => (
                        <button
                          key={q.id}
                          onClick={() => {
                            setSelectedQube(q);
                            setIsQubeDropdownOpen(false);
                            navigate(`/scan-qube/${q.id}`, { replace: true });
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-mono flex items-center justify-between transition-colors cursor-pointer ${selectedQube?.id === q.id
                            ? 'bg-[#FF3B3B]/15 text-white font-bold border border-[#FF3B3B]/30'
                            : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                            }`}
                        >
                          <span className="truncate">{q.qubeName}</span>
                          <span className="text-[10px] text-zinc-400 shrink-0 font-normal">
                            {q.visibility}
                          </span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {selectedQube && (
                <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                  <span>{selectedQube.repoOwner}/{selectedQube.repoName}</span>
                  {selectedQube.githubUrl && (
                    <a
                      href={selectedQube.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="View GitHub Repository"
                      className="text-zinc-500 hover:text-white transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* DevSecOps Telemetry Metadata Chips */}
            <div className="flex items-center gap-2 mt-2 flex-wrap font-mono text-xs">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#121620] border border-white/[0.08] text-zinc-300">
                <GitBranch className="w-3.5 h-3.5 text-[#FF3B3B]" />
                <span className="text-zinc-400">Branch:</span>
                <span className="text-white font-semibold">{selectedQube?.defaultBranch || 'main'}</span>
              </div>

              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#121620] border border-white/[0.08] text-zinc-300">
                <GitCommit className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-zinc-400">Commit:</span>
                <span className="text-white font-semibold">{displayCommit}</span>
              </div>

              {activeJobId && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#121620] border border-white/[0.08] text-zinc-300">
                  <Terminal className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-zinc-400">Job:</span>
                  <span className="text-white font-semibold">{activeJobId.substring(0, 8)}</span>
                </div>
              )}

              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{isScanning ? 'LIVE SCAN' : 'READY'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Controls (matching Webhook Logs action bar) */}
        <div className="flex items-center gap-2.5 flex-wrap self-end lg:self-center">
          <button
            onClick={() => loadScanDetails(activeJobId || undefined)}
            className="px-3 py-1.5 rounded-xl text-xs font-mono font-semibold bg-[#121620] text-zinc-300 border border-white/[0.08] hover:border-white/20 hover:text-white transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
            title="Refresh Scan Metadata"
          >
            <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
            <span>Sync</span>
          </button>

          <button
            onClick={handleTriggerScan}
            disabled={isScanning}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 shadow-[0_0_15px_rgba(225,29,46,0.3)] active:scale-95 ${isScanning
              ? 'bg-red-950/40 text-red-300 border border-red-500/30 cursor-not-allowed'
              : 'bg-[#E11D2E] text-white border border-red-500/50 hover:bg-[#FF2D2D]'
              }`}
          >
            {isScanning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Scanning...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Run Scan</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── 2. TOP SECURITY & ENGINE TELEMETRY METRICS (Matching Webhook Logs 5-col grid) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Metric 1: Pipeline State */}
        <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-[#FF2D2D]/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
              Pipeline Stage
            </span>
            <Activity className="w-3.5 h-3.5 text-[#FF2D2D]" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm sm:text-base font-extrabold font-mono text-white truncate uppercase">
              {currentStage.replace(/_/g, ' ')}
            </span>
            {isScanning && (
              <span className="text-[11px] font-mono font-bold text-amber-400 flex items-center">
                <Clock className="w-3 h-3 mr-0.5" /> {elapsedTime}s
              </span>
            )}
          </div>
          <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${currentStage === 'COMPLETED'
                ? 'bg-emerald-500 w-full'
                : currentStage === 'FAILED'
                  ? 'bg-red-500 w-full'
                  : 'bg-gradient-to-r from-red-600 to-[#FF2D2D] w-[65%] animate-pulse'
                }`}
            />
          </div>
        </div>

        {/* Metric 2: Critical Findings */}
        <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-red-500/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
              Critical
            </span>
            <AlertCircle className="w-3.5 h-3.5 text-red-500" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-red-500">
              {severityCounts.critical}
            </span>
            <span className="text-[10px] font-mono font-bold text-red-400 px-1.5 py-0.5 rounded bg-red-500/10 border border-red-500/20">
              BLOCKER
            </span>
          </div>
          <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-red-500"
              style={{
                width: `${Math.min(100, severityCounts.critical * 25)}%`,
              }}
            />
          </div>
        </div>

        {/* Metric 3: High Severity */}
        <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-amber-500/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
              High Severity
            </span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-amber-400">
              {severityCounts.high}
            </span>
            <span className="text-[10px] font-mono font-bold text-amber-400 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
              RISK
            </span>
          </div>
          <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500"
              style={{
                width: `${Math.min(100, severityCounts.high * 20)}%`,
              }}
            />
          </div>
        </div>

        {/* Metric 4: Medium & Low */}
        <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-yellow-500/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
              Med / Low
            </span>
            <ShieldAlert className="w-3.5 h-3.5 text-yellow-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-yellow-400">
              {severityCounts.medium + severityCounts.low}
            </span>
            <span className="text-[10px] font-mono font-bold text-yellow-400 px-1.5 py-0.5 rounded bg-yellow-500/10 border border-yellow-500/20">
              WARNINGS
            </span>
          </div>
          <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-yellow-500"
              style={{
                width: `${Math.min(100, (severityCounts.medium + severityCounts.low) * 15)}%`,
              }}
            />
          </div>
        </div>

        {/* Metric 5: Total Findings */}
        <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-emerald-500/30 transition-all shadow-md relative overflow-hidden group col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
              Total Normalized
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-white">
              {severityCounts.total}
            </span>
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${severityCounts.total === 0
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-red-500/10 text-red-400 border-red-500/20'
                }`}
            >
              {severityCounts.total === 0 ? 'CLEAN' : 'ACTION REQ'}
            </span>
          </div>
          <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={`h-full ${severityCounts.total === 0 ? 'bg-emerald-500 w-full' : 'bg-red-500 w-[80%]'
                }`}
            />
          </div>
        </div>
      </div>

      {/* ── 3. DOCKER SECURITY SCANNERS HUD (Semgrep, Gitleaks, Trivy) ── */}
      <div className="p-3 rounded-xl bg-[#0F131A] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-mono font-bold uppercase tracking-wider text-zinc-400 mr-2 flex items-center gap-1.5">
            <SiWpengine className="w-4 h-4 text-[#FF3B3B]" />
            Engines Active:
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { id: 'SEMGREP', name: 'Semgrep SAST', desc: 'Code AST' },
              { id: 'GITLEAKS', name: 'Gitleaks Secrets', desc: 'Entropy' },
              { id: 'TRIVY', name: 'Trivy SCA', desc: 'SBOM/CVE' },
            ].map((tool) => {
              const status = toolStatuses[tool.id] || 'PENDING';
              return (
                <div
                  key={tool.id}
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-sm border text-xs font-mono font-semibold transition-all bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30  hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 transition-all duration-300 `}
                >
                  <FaTerminal className='w-4- h-4 text-red-400' />
                  <span className="font-bold">{tool.name}</span>
                  <span className="text-[10px] opacity-60">[{status}]</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold uppercase font-mono text-zinc-400">
          <FaDocker className='w-4 h-4 text-red-400' />
          <span>Docker Isolated Runtime</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 rounded-xl bg-[#0D1017] border border-white/[0.08] p-4 flex flex-col gap-3 shadow-xl">
          <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-white">
              <SiVultr className="w-3.5 h-3.5 text-[#FF3B3B]" />
              <span>Scan Pipeline Matrix</span>
            </div>
            <span className="text-[10px] font-mono text-zinc-400">v1.0.0</span>
          </div>

          <div className="space-y-2 relative">
            <div className="absolute left-[19px] top-4 bottom-4 w-px bg-white/[0.07] z-0" />

            {PIPELINE_STAGES.map((step) => {
              const state = getStageState(step.id);
              const StepIcon = step.icon;

              return (
                <div
                  key={step.id}
                  className={`relative z-10 flex items-start gap-3 p-2.5 rounded-lg border transition-all ${state === 'active'
                    ? 'bg-[#FF3B3B]/10 border-[#FF3B3B]/35 shadow-[0_0_15px_rgba(255,59,59,0.15)]'
                    : state === 'completed'
                      ? 'bg-emerald-500/[0.04] border-emerald-500/20 text-zinc-300'
                      : 'bg-white/[0.01] border-transparent text-zinc-500'
                    }`}
                >
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border transition-all text-xs font-mono ${state === 'completed'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                      : state === 'active'
                        ? 'bg-[#FF3B3B]/20 border-[#FF3B3B] text-[#FF3B3B] shadow-[0_0_10px_rgba(255,59,59,0.3)]'
                        : 'bg-zinc-900 border-white/[0.08] text-zinc-500'
                      }`}
                  >
                    {state === 'completed' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : state === 'active' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <StepIcon className="w-3.5 h-3.5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <h4
                        className={`text-xs font-bold font-sans truncate ${state === 'active'
                          ? 'text-white'
                          : state === 'completed'
                            ? 'text-emerald-300'
                            : 'text-zinc-400'
                          }`}
                      >
                        {step.label}
                      </h4>
                      <span className="text-[9px] font-mono text-zinc-400 shrink-0 uppercase">
                        {step.engine}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 leading-tight mt-0.5 truncate">
                      {step.sublabel}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* AI Remediation Quick Hook */}
          <div className="mt-2 p-3 rounded-lg bg-[#121620] border border-[#FF3B3B]/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#FF3B3B] shrink-0" />
              <div>
                <p className="text-xs font-bold text-white">AI Remediation Core</p>
                <p className="text-[10px] text-zinc-400">Ready to patch vulnerabilities</p>
              </div>
            </div>
            <button
              onClick={() => navigate('/ai-remediation')}
              className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-[#FF3B3B]/10 hover:bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30 transition-all shrink-0"
            >
              Open Fix
            </button>
          </div>
        </div>

        {/* Right Side: Deep Obsidian Fixed Terminal Frame with Inset Border */}
        <div className="lg:col-span-8 flex flex-col scrollbar-hide">
          {/* Outer Frame with line border (mkae the round core less round + line border away from outer line of terminal) */}
          <div className="relative rounded-md p-3 shadow-2xl overflow-hidden scrollbar-hide">
            {/* Outer Subtle Cyber Corner Notches */}
            <div className="absolute top-1.5 left-1.5 w-2 h-2 border-t border-l border-[#FF3B3B]/40 pointer-events-none" />
            <div className="absolute top-1.5 right-1.5 w-2 h-2 border-t border-r border-[#FF3B3B]/40 pointer-events-none" />
            <div className="absolute bottom-1.5 left-1.5 w-2 h-2 border-b border-l border-[#FF3B3B]/40 pointer-events-none" />
            <div className="absolute bottom-1.5 right-1.5 w-2 h-2 border-b border-r border-[#FF3B3B]/40 pointer-events-none" />

            {/* Inset Line Border Spaced Away From Outer Line (The Inner Terminal Console) */}
            <div className="rounded-lg border border-white/[0.06] bg-[#020408] overflow-hidden flex flex-col h-[520px] relative scrollbar-hide">
              {/* Terminal Top Control Bar */}
              <div className="px-3.5 py-2.5 bg-[#070A0F] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 select-none">
                {/* Window Dots & Tab Switcher */}
                <div className="flex items-center gap-3">
                  {/* <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]/80 inline-block border border-red-600/40" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]/80 inline-block border border-yellow-600/40" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]/80 inline-block border border-green-600/40" />
                  </div> */}

                  <div className="flex items-center bg-[#0D1117] rounded-md p-0.5 border border-white/[0.06]">
                    <button
                      onClick={() => setActiveTab('logs')}
                      className={`px-2.5 py-1 rounded cursor-pointer text-xs font-mono font-bold flex items-center gap-1.5 transition-all ${activeTab === 'logs'
                        ? 'bg-[#181E29] text-white shadow-sm border border-white/[0.08]'
                        : 'text-zinc-400 hover:text-white'
                        }`}
                    >
                      <Terminal className="w-3 h-3 text-[#FF3B3B]" />
                      <span>Console Logs</span>
                    </button>
                    <button
                      onClick={() => {
                        setActiveTab('findings');
                        if (findings.length === 0) loadScanDetails();
                      }}
                      className={`px-2.5 py-1 rounded cursor-pointer text-xs font-mono font-bold flex items-center gap-1.5 transition-all ${activeTab === 'findings'
                        ? 'bg-[#181E29] text-white shadow-sm border border-white/[0.08]'
                        : 'text-zinc-400 hover:text-white'
                        }`}
                    >
                      <SiVultr className="w-3 h-3 text-amber-400" />
                      <span>
                        Findings (
                        {findings.length > 0 ? findings.length : severityCounts.total}
                        )
                      </span>
                    </button>
                  </div>
                </div>

                {/* Right Terminal Utilities */}
                <div className="flex items-center gap-1.5 scrollbar-hide">
                  {activeTab === 'logs' && (
                    <>
                      {/* Search in logs */}
                      <div className="relative hidden sm:block">
                        <Search className="w-3 h-3 text-zinc-400 absolute left-2 top-2" />
                        <input
                          type="text"
                          placeholder="Filter logs..."
                          value={logSearchQuery}
                          onChange={(e) => setLogSearchQuery(e.target.value)}
                          className="pl-7 pr-2 py-0.5 h-6 text-[10px] font-mono bg-[#0D1017] border border-white/[0.08] rounded text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF3B3B]/50 w-28 lg:w-36"
                        />
                      </div>

                      {/* Log Level Filter */}
                      <select
                        value={logFilterLevel}
                        onChange={(e) => setLogFilterLevel(e.target.value as any)}
                        className="h-6 px-1.5 text-[10px] font-mono bg-[#0D1017] border border-white/[0.08] rounded text-zinc-300 focus:outline-none focus:border-[#FF3B3B]/50 cursor-pointer"
                      >
                        <option value="ALL">ALL</option>
                        <option value="INFO">INFO</option>
                        <option value="WARN">WARN</option>
                        <option value="ERROR">ERROR</option>
                        <option value="SUCCESS">SUCCESS</option>
                      </select>

                      {/* Follow stream autoscroll toggle */}
                      <button
                        onClick={() => setIsAutoScroll(!isAutoScroll)}
                        className={`h-6 px-2 rounded text-[10px] font-mono font-semibold border flex items-center gap-1 transition-all ${isAutoScroll
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-zinc-800/80 text-zinc-400 border-zinc-700'
                          }`}
                        title="Toggle Auto-Scroll Follow"
                      >
                        {isAutoScroll ? (
                          <Pause className="w-2.5 h-2.5" />
                        ) : (
                          <Play className="w-2.5 h-2.5" />
                        )}
                        <span className="hidden md:inline">Follow</span>
                      </button>

                      {/* Clear Console */}
                      <button
                        onClick={() => setLogs([])}
                        className="h-6 px-2 rounded  cursor-pointer text-[10px] font-mono text-zinc-400 hover:text-white bg-[#0D1017] border border-white/[0.08] hover:border-white/20 transition-all"
                        title="Clear console view"
                      >
                        <FaTrash className="w-3 h-3 text-red-400" />
                      </button>

                      {/* Copy output */}
                      <button
                        onClick={handleCopyLogs}
                        className="h-6 px-2 rounded text-[10px] font-mono text-zinc-400 hover:text-white bg-[#0D1017] border border-white/[0.08] hover:border-white/20 transition-all"
                        title="Copy all output"
                      >
                        <Copy className="w-3 h-3" />
                      </button>

                      {/* Download logs */}
                      <button
                        onClick={handleDownloadLogs}
                        className="h-6 px-2 rounded text-[10px] font-mono text-zinc-400 hover:text-white bg-[#0D1017] border border-white/[0.08] hover:border-white/20 transition-all"
                        title="Download raw log file"
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* ── Content Viewport (Fixed Height, Internal Scrolling) ── */}
              {activeTab === 'logs' ? (
                <div
                  ref={scrollRef}
                  className="flex-1 overflow-y-auto p-3.5 sm:p-4 font-mono scrollbar-hide text-xs leading-relaxed select-text space-y-1 custom-scrollbar bg-[#020408]"
                >
                  {filteredLogs.length === 0 && (
                    <div className="py-16 text-center text-zinc-400 font-mono text-xs flex flex-col items-center justify-center gap-2">
                      <Terminal className="w-6 h-6 text-zinc-600 animate-pulse" />
                      {currentStage === 'QUEUED' || isScanning
                        ? 'Connecting to JQube SSE telemetry stream...'
                        : 'No terminal logs captured yet. Click "Run Scan" to initialize.'}
                    </div>
                  )}

                  {filteredLogs.map((line, idx) => {
                    let colorClass = 'text-zinc-300';
                    let markerClass = 'text-zinc-600';

                    if (line.includes('[INFO]')) {
                      colorClass = 'text-sky-300';
                      markerClass = 'text-sky-500';
                    } else if (line.includes('[WARN]')) {
                      colorClass = 'text-amber-300';
                      markerClass = 'text-amber-500';
                    } else if (line.includes('[ERROR]')) {
                      colorClass = 'text-red-400 font-semibold';
                      markerClass = 'text-red-500';
                    } else if (line.includes('[SUCCESS]')) {
                      colorClass = 'text-emerald-300 font-semibold';
                      markerClass = 'text-emerald-500';
                    }

                    // Format file paths with clickable/styled line highlight
                    const formattedLine = line.replace(
                      /([a-zA-Z0-9_\-\./]+\.(java|js|ts|tsx|py|go|rs|json|yml|yaml)):(\d+)/g,
                      '<span class="text-[#FF3B3B] underline underline-offset-2 decoration-[#FF3B3B]/40 hover:decoration-[#FF3B3B] cursor-pointer">$1:$3</span>'
                    );

                    return (
                      <div
                        key={idx}
                        className="flex items-start gap-2 hover:bg-white/[0.02] px-1 py-0.5 rounded transition-colors group"
                      >
                        <span className="text-[10px] text-zinc-600 select-none shrink-0 w-8 text-right font-mono">
                          {idx + 1}
                        </span>
                        <span className={`text-[10px] shrink-0 select-none ${markerClass}`}>
                          &gt;
                        </span>
                        <span
                          className={`flex-1 break-all ${colorClass}`}
                          dangerouslySetInnerHTML={{ __html: formattedLine }}
                        />
                      </div>
                    );
                  })}

                  {isScanning && (
                    <div className="flex items-center gap-2 pt-1 text-[#FF3B3B] font-mono text-xs">
                      <span className="w-8 text-right text-[10px] text-zinc-600 select-none">
                        {filteredLogs.length + 1}
                      </span>
                      <span className="animate-pulse font-bold">&gt; _</span>
                    </div>
                  )}
                </div>
              ) : (
                /* Findings Viewport (Fixed Height, Internal Scrolling) */
                <div className="flex-1 overflow-y-auto p-4 scrollbar-hide space-y-3 custom-scrollbar bg-[#020408]">
                  {findings.length === 0 ? (
                    <div className="text-center py-20 text-zinc-400 font-mono text-xs flex flex-col items-center justify-center gap-2">
                      <ShieldCheck className="w-8 h-8 text-emerald-400" />
                      <p className="text-white font-bold">
                        {currentStage === 'COMPLETED'
                          ? 'Zero Security Vulnerabilities Detected'
                          : 'Scan in progress. Findings will appear here dynamically.'}
                      </p>
                      <p className="text-[11px] text-zinc-400 max-w-sm">
                        All scanned files passed normalized AST, entropy, and dependency checks.
                      </p>
                    </div>
                  ) : (
                    findings.map((f, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-lg bg-[#0A0E15] border border-white/[0.06] hover:border-[#FF3B3B]/30 transition-all"
                      >
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${getSeverityBadgeClass(
                                f.severity
                              )}`}
                            >
                              {f.severity}
                            </span>
                            <span className="text-xs font-mono font-bold text-zinc-300 bg-white/[0.05] px-2 py-0.5 rounded border border-white/[0.08]">
                              {f.scanner}
                            </span>
                            <span className="text-xs font-mono font-bold text-white">
                              {f.ruleId}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {f.cve && (
                              <span className="text-[10px] font-mono font-bold text-red-400 bg-red-500/10 px-2 py-0.5 rounded border border-red-500/25">
                                {f.cve}
                              </span>
                            )}
                            <button
                              onClick={() =>
                                navigate('/ai-remediation', {
                                  state: {
                                    finding: f,
                                    qubeId: selectedQube?.id,
                                    jobId: activeJobId,
                                  },
                                })
                              }
                              className="px-2 py-1 rounded text-[10px] font-mono font-bold bg-[#FF3B3B] hover:bg-[#FF2D2D] text-white transition-all flex items-center gap-1 shadow-sm"
                            >
                              <Bot className="w-3 h-3" />
                              <span>Fix with AI</span>
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-zinc-300 mb-2 font-sans leading-relaxed">
                          {f.description}
                        </p>

                        <div className="text-xs font-mono text-zinc-400 flex items-center gap-2 pt-1 border-t border-white/[0.04]">
                          <FileText className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
                          <span className="text-zinc-300">
                            {f.filePath}
                            {f.lineStart ? `:${f.lineStart}` : ''}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Terminal Bottom Status Footer */}
              <div className="px-3.5 py-1.5 bg-[#05070B] border-t border-white/[0.06] flex items-center justify-between text-[10px] font-mono text-zinc-400 select-none">
                <div className="flex items-center gap-3">
                  <span>Lines: <strong className="text-white">{filteredLogs.length}</strong></span>
                  <span>•</span>
                  <span>Buffer: <strong className="text-emerald-400">HEALTHY</strong></span>
                  <span>•</span>
                  <span>Stream: <strong className="text-white">{isScanning ? 'LIVE_SSE' : 'IDLE'}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <span>UTF-8</span>
                  <span>•</span>
                  <span>JQube Scanner Engine</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

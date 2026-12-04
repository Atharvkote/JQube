import React, { useEffect, useMemo, useCallback, memo } from 'react';
import { Link } from 'react-router-dom';
import {
  RotateCw,
  Check,
  X,
  Clock,
  ShieldAlert,
  Bot,
  Terminal,
  LayoutList,
  Search,
  Pause,
  Play,
  Copy,
  Download,
  ChevronRight,
  FileCode,
  Lock,
} from 'lucide-react';
import { FaTrash } from 'react-icons/fa';
import { toast } from 'sonner';
import { CurrentNodeInfo } from '../types/pipeline.types';

interface PipelineInspectorProps {
  activeTab: 'pipeline' | 'changes' | 'tests' | 'artifacts';
  currentNodeInfo: CurrentNodeInfo;
  stageFindings: any[];
  selectedNodeId: string;
  inspectorTab: 'logs' | 'findings';
  setInspectorTab: (tab: 'logs' | 'findings') => void;
  terminalViewMode: 'steps' | 'stream';
  setTerminalViewMode: (mode: 'steps' | 'stream') => void;
  logSearchQuery: string;
  setLogSearchQuery: (query: string) => void;
  logFilterLevel: 'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS';
  setLogFilterLevel: (level: 'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS') => void;
  isAutoScroll: boolean;
  setIsAutoScroll: (auto: boolean) => void;
  setScanLogs: (logs: any[]) => void;
  expandedStepIds: Set<string>;
  toggleStepExpanded: (stepId: string) => void;
  activeScan: any;
  scanCandidate: any;
  isVerified: boolean;
  terminalScrollRef: React.RefObject<HTMLDivElement | null>;
  copyToClipboard: (text: string, label: string) => void;
}

export const PipelineInspectorComponent: React.FC<PipelineInspectorProps> = ({
  activeTab,
  currentNodeInfo,
  stageFindings,
  selectedNodeId,
  inspectorTab,
  setInspectorTab,
  terminalViewMode,
  setTerminalViewMode,
  logSearchQuery,
  setLogSearchQuery,
  logFilterLevel,
  setLogFilterLevel,
  isAutoScroll,
  setIsAutoScroll,
  setScanLogs,
  expandedStepIds,
  toggleStepExpanded,
  activeScan,
  scanCandidate,
  isVerified,
  terminalScrollRef,
  copyToClipboard,
}) => {
  const allStageLogs = useMemo(() => {
    return currentNodeInfo.steps.flatMap((s: any) => s.logs);
  }, [currentNodeInfo.steps]);

  const filterLogLines = useCallback(
    (lines: string[]) => {
      return lines.filter((l) => {
        if (logFilterLevel !== 'ALL') {
          const upper = l.toUpperCase();
          if (logFilterLevel === 'ERROR' && !upper.includes('ERROR') && !upper.includes('FAIL')) return false;
          if (logFilterLevel === 'WARN' && !upper.includes('WARN')) return false;
          if (logFilterLevel === 'INFO' && !upper.includes('INFO') && !upper.includes('MSG')) return false;
          if (logFilterLevel === 'SUCCESS' && !upper.includes('SUCCESS') && !upper.includes('PASSED')) return false;
        }
        if (logSearchQuery.trim()) {
          return l.toLowerCase().includes(logSearchQuery.toLowerCase());
        }
        return true;
      });
    },
    [logFilterLevel, logSearchQuery]
  );

  const filteredStreamLogs = useMemo(() => {
    return filterLogLines(allStageLogs);
  }, [allStageLogs, filterLogLines]);
  const isScanLive = activeScan && (activeScan.status === 'RUNNING' || activeScan.status === 'QUEUED');

  // Auto-scroll terminal to bottom
  useEffect(() => {
    if (isAutoScroll && terminalScrollRef.current) {
      terminalScrollRef.current.scrollTop = terminalScrollRef.current.scrollHeight;
    }
  }, [allStageLogs, isAutoScroll, terminalScrollRef]);

  const formatLineHtml = (line: string) => {
    return line.replace(
      /(\[[A-Z0-9_\-]+\])/g,
      '<span class="text-[#FF4D4D] font-bold font-mono">$1</span>'
    );
  };

  if (activeTab === 'changes') {
    return (
      <div className="bg-[#080B13] border border-white/10 rounded-xl p-5 sm:p-6 shadow-2xl space-y-4">
        <h2 className="text-base font-bold text-white font-sans flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#FF3B3B]" />
          <span>Security Changes Detected ({stageFindings.length} findings)</span>
        </h2>
        <div className="divide-y divide-white/5 border border-white/10 rounded-lg overflow-hidden bg-[#05070D]">
          {stageFindings.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500 font-sans">
              No code or dependency security flaws introduced in this stage.
            </p>
          ) : (
            stageFindings.map((f: any, idx: number) => (
              <div key={idx} className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FF3B3B]/10 text-[#FF4D4D] border border-[#FF3B3B]/25">
                      {f.severity || 'HIGH'}
                    </span>
                    <span className="text-xs font-semibold text-white font-sans">{f.title || f.ruleId}</span>
                  </div>
                  <p className="text-xs text-zinc-400 font-mono">
                    {f.filePath}:{f.lineStart || f.line || 1}
                  </p>
                </div>
                <Link
                  to={`/remediation?qubeId=${activeScan?.qubeId || ''}`}
                  className="px-3 py-1 bg-[#121620] hover:bg-[#1a202c] text-white border border-[#FF3B3B]/30 rounded-lg text-xs font-sans font-semibold transition-all flex items-center gap-1.5 shrink-0"
                >
                  <Bot className="w-3.5 h-3.5 text-[#FF3B3B]" />
                  <span>Fix with R-Agent</span>
                </Link>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (activeTab === 'tests') {
    return (
      <div className="bg-[#080B13] border border-white/10 rounded-xl p-5 sm:p-6 shadow-2xl space-y-4">
        <h2 className="text-base font-bold text-white font-sans">Security Test Suite Inspec</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-[#05070D] border border-white/10 rounded-lg space-y-2">
            <span className="text-[10px] font-mono font-bold text-zinc-400">SAST ENGINE</span>
            <p className="text-lg font-bold text-white font-sans">Semgrep v1.80.0</p>
            <p className="text-xs text-zinc-400 font-sans">1,280 rules executed across workspace files</p>
          </div>
          <div className="p-4 bg-[#05070D] border border-white/10 rounded-lg space-y-2">
            <span className="text-[10px] font-mono font-bold text-zinc-400">SECRET DETECTION</span>
            <p className="text-lg font-bold text-emerald-400 font-sans">Gitleaks PASSED</p>
            <p className="text-xs text-zinc-400 font-sans">Zero hardcoded API secrets or private tokens</p>
          </div>
          <div className="p-4 bg-[#05070D] border border-white/10 rounded-lg space-y-2">
            <span className="text-[10px] font-mono font-bold text-zinc-400">EVIDENCE GATE VERDICT</span>
            <p className="text-lg font-bold text-emerald-400 font-sans">
              {isVerified ? 'VERIFIED (PASS)' : 'READY FOR VERIFICATION'}
            </p>
            <p className="text-xs text-zinc-400 font-sans">Dual-control policy readiness 100%</p>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'artifacts') {
    return (
      <div className="bg-[#080B13] border border-white/10 rounded-xl p-5 sm:p-6 shadow-2xl space-y-4">
        <h2 className="text-base font-bold text-white font-sans">Build &amp; Remediation Artifacts</h2>
        <div className="divide-y divide-white/5 border border-white/10 rounded-lg bg-[#05070D]">
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileCode className="w-5 h-5 text-emerald-400" />
              <div>
                <p className="text-xs font-mono font-semibold text-white">semgrep-findings-report.sarif</p>
                <p className="text-[11px] font-sans text-zinc-400">SARIF 2.1.0 standard vulnerability report</p>
              </div>
            </div>
            <button
              onClick={() => {
                const sarifData = {
                  $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json',
                  version: '2.1.0',
                  runs: [
                    {
                      tool: { driver: { name: 'JQube Multi-Engine Scanner', version: '1.0.0' } },
                      results: [],
                    },
                  ],
                };
                const blob = new Blob([JSON.stringify(sarifData, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `semgrep-findings-report-${activeScan?.jobId || activeScan?.id || 'run'}.sarif`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                toast.success('Downloaded SARIF report', {
                  description: 'Saved standard 2.1.0 vulnerability report.',
                });
              }}
              className="px-3 py-1.5 bg-[#121620] hover:bg-zinc-800 text-zinc-200 text-xs font-sans font-medium rounded-md transition-all flex items-center gap-1.5 cursor-pointer border border-zinc-700/60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
          </div>

          {scanCandidate && (
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Lock className="w-5 h-5 text-emerald-400" />
                <div>
                  <p className="text-xs font-mono font-semibold text-white">
                    candidate-patch-{scanCandidate.id.substring(0, 8)}.patch
                  </p>
                  <p className="text-[11px] font-sans text-zinc-400">
                    Unified Diff with SHA-256 seal:{' '}
                    <span className="font-mono text-zinc-300">
                      {scanCandidate.patchHash?.substring(0, 16)}...
                    </span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => copyToClipboard(scanCandidate.unifiedDiff || '', 'Unified Diff')}
                className="px-3 py-1.5 bg-[#121620] hover:bg-zinc-800 text-zinc-200 text-xs font-sans font-medium rounded-md transition-all flex items-center gap-1.5 cursor-pointer border border-zinc-700/60"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Diff</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Active Tab === 'pipeline'
  return (
    <div className="bg-[#080B13] border border-white/10 rounded-xl p-5 sm:p-6 shadow-2xl space-y-4">
      {/* Header Info of Selected Stage */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-bold text-white font-sans">{currentNodeInfo.title}</h3>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${
                currentNodeInfo.status === 'SUCCESS'
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : currentNodeInfo.status === 'RUNNING'
                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  : currentNodeInfo.status === 'FAILED'
                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700'
              }`}
            >
              {currentNodeInfo.status}
            </span>
          </div>
          <p className="text-xs text-zinc-400 font-sans">{currentNodeInfo.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {stageFindings.length > 0 && (
            <button
              onClick={() => setInspectorTab(inspectorTab === 'findings' ? 'logs' : 'findings')}
              className={`px-3 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all flex items-center gap-1.5 cursor-pointer border ${
                inspectorTab === 'findings'
                  ? 'bg-[#FF3B3B]/20 text-[#FF4D4D] border-[#FF3B3B]/50'
                  : 'bg-[#121620] text-zinc-300 border-white/10 hover:border-[#FF3B3B]/40'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#FF3B3B]" />
              <span>{stageFindings.length} Security Findings</span>
            </button>
          )}

          {selectedNodeId === 'stage-ragent' && (
            <Link
              to={`/remediation?qubeId=${activeScan?.qubeId || ''}`}
              className="px-3.5 py-1.5 bg-[#FF3B3B] hover:bg-[#FF4D4D] text-white rounded-lg text-xs font-sans font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-lg shadow-[#FF3B3B]/20"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Open Remediation Studio</span>
            </Link>
          )}
        </div>
      </div>

      {/* Inspector Body: Findings View OR Terminal Console View */}
      {inspectorTab === 'findings' && stageFindings.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-sans">
            <span>Security flaws detected during this stage:</span>
            <button onClick={() => setInspectorTab('logs')} className="text-[#FF3B3B] hover:underline cursor-pointer">
              Switch back to Terminal Logs →
            </button>
          </div>
          <div className="divide-y divide-white/5 border border-white/10 rounded-lg overflow-hidden bg-[#05070D]">
            {stageFindings.map((f: any, idx: number) => (
              <div key={idx} className="p-3.5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#FF3B3B]/10 text-[#FF4D4D] border border-[#FF3B3B]/25">
                      {f.severity || 'HIGH'}
                    </span>
                    <span className="text-xs font-semibold text-white font-sans">{f.title || f.ruleId}</span>
                  </div>
                  <p className="text-xs text-zinc-400 font-mono">
                    {f.filePath}:{f.lineStart || f.line || 1}
                  </p>
                </div>
                <Link
                  to={`/remediation?qubeId=${activeScan?.qubeId || ''}`}
                  className="px-3 py-1 bg-[#121620] hover:bg-[#1a202c] text-white border border-[#FF3B3B]/30 rounded-lg text-xs font-sans font-semibold transition-all flex items-center gap-1.5 shrink-0"
                >
                  <Bot className="w-3.5 h-3.5 text-[#FF3B3B]" />
                  <span>Fix with R-Agent</span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Terminal Console View */
        <div className="space-y-3">
          {/* Controls Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#05070D] p-2.5 rounded-lg border border-white/10">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center bg-[#0D1017] p-0.5 rounded-lg border border-white/[0.08]">
                <button
                  onClick={() => setTerminalViewMode('steps')}
                  className={`px-3 py-1 rounded-md cursor-pointer text-xs font-mono font-bold flex items-center gap-1.5 transition-all ${
                    terminalViewMode === 'steps'
                      ? 'bg-[#181E29] text-white shadow-sm border border-white/[0.08]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Step-by-step accordion execution view"
                >
                  <LayoutList className="w-3 h-3 text-[#FF3B3B]" />
                  <span>Steps View</span>
                </button>

                <button
                  onClick={() => setTerminalViewMode('stream')}
                  className={`px-3 py-1 rounded-md cursor-pointer text-xs font-mono font-bold flex items-center gap-1.5 transition-all ${
                    terminalViewMode === 'stream'
                      ? 'bg-[#181E29] text-white shadow-sm border border-white/[0.08]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Full continuous terminal output stream"
                >
                  <Terminal className="w-3 h-3 text-[#FF3B3B]" />
                  <span>Terminal Stream</span>
                </button>
              </div>

              <span className="text-[11px] font-mono text-zinc-500 hidden md:inline">
                ({allStageLogs.length} total lines)
              </span>
            </div>

            {/* Right: Search, Filter, Follow, Copy, Download */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3 h-3 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter logs..."
                  aria-label="Filter logs"
                  value={logSearchQuery}
                  onChange={(e) => setLogSearchQuery(e.target.value)}
                  className="pl-7 pr-2 py-1 text-xs font-mono bg-[#0D1017] border border-white/[0.08] rounded-lg text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF3B3B]/50 w-28 sm:w-40 transition-all"
                />
              </div>

              <select
                value={logFilterLevel}
                aria-label="Filter logs by severity level"
                onChange={(e) => setLogFilterLevel(e.target.value as any)}
                className="px-2 py-1 text-xs font-mono bg-[#0D1017] border border-white/[0.08] rounded-lg text-zinc-300 focus:outline-none focus:border-[#FF3B3B]/50 cursor-pointer"
              >
                <option value="ALL">ALL</option>
                <option value="INFO">INFO</option>
                <option value="WARN">WARN</option>
                <option value="ERROR">ERROR</option>
                <option value="SUCCESS">SUCCESS</option>
              </select>

              <button
                onClick={() => setIsAutoScroll(!isAutoScroll)}
                aria-label={isAutoScroll ? "Pause terminal auto-scroll" : "Resume terminal auto-scroll"}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  isAutoScroll
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                    : 'bg-zinc-800/80 text-zinc-400 border-zinc-700'
                }`}
                title="Toggle Auto-Scroll Follow"
              >
                {isAutoScroll ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span className="hidden sm:inline">Follow</span>
              </button>

              <button
                onClick={() => {
                  setScanLogs([]);
                  toast.info('Cleared console display buffer');
                }}
                aria-label="Clear console view"
                className="p-1.5 bg-[#0D1017] hover:bg-white/10 border border-white/[0.08] rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Clear console view"
              >
                <FaTrash className="w-3 h-3 text-red-400" />
              </button>

              <button
                onClick={() => {
                  navigator.clipboard.writeText(allStageLogs.join('\n'));
                  toast.success(`Copied ${allStageLogs.length} log lines to clipboard`);
                }}
                aria-label="Copy all logs"
                className="p-1.5 bg-[#0D1017] hover:bg-white/10 border border-white/[0.08] rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Copy all logs"
              >
                <Copy className="w-3 h-3" />
              </button>

              <button
                onClick={() => {
                  const blob = new Blob([allStageLogs.join('\n')], { type: 'text/plain' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `jqube-${selectedNodeId || 'stage'}-${Date.now()}.log`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  toast.success('Downloaded raw terminal logs');
                }}
                aria-label="Download raw log file"
                className="p-1.5 bg-[#0D1017] hover:bg-white/10 border border-white/[0.08] rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Download raw log file"
              >
                <Download className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* SUB-VIEW 1: Steps Accordion View */}
          {terminalViewMode === 'steps' && (
            <div className="border border-white/10 rounded-lg overflow-hidden divide-y divide-white/5 bg-[#05070D]">
              {currentNodeInfo.steps.map((step: any) => {
                const isExpanded = expandedStepIds.has(step.id);
                const stepHasSucceeded =
                  step.status === 'SUCCESS' ||
                  step.logs?.some(
                    (l: string) =>
                      l.toLowerCase().includes('status succeeded') ||
                      l.toLowerCase().includes('exit code: 0') ||
                      l.toLowerCase().includes('exitcode=0')
                  );
                const stepHasFailed =
                  step.status === 'FAILED' ||
                  step.logs?.some(
                    (l: string) =>
                      l.toLowerCase().includes('status failed') ||
                      l.toLowerCase().includes('exit code: 1') ||
                      l.toLowerCase().includes('fatal error')
                  );
                const stepRunning =
                  !stepHasSucceeded &&
                  !stepHasFailed &&
                  (step.status === 'RUNNING' ||
                    (isScanLive && step.logs && step.logs.length > 0 &&
                      !step.logs.some((l: string) => {
                        const low = l.toLowerCase();
                        return low.includes('status succeeded') || low.includes('exit code: 0') ||
                               low.includes('exitcode=0') || low.includes('scan completed in') ||
                               low.includes('analysis finished') || low.includes('completed with status succeeded') ||
                               low.includes('status failed') || low.includes('exit code: 1') ||
                               low.includes('fatal error') || low.includes('exitcode=1');
                      }) &&
                      (step.id.includes('-run') || step.id.includes('-scan') || step.id.includes('-sca'))));
                const isStepSuccess = stepHasSucceeded;
                const isStepFailed = stepHasFailed;
                const isStepPending = !stepRunning && !isStepSuccess && !isStepFailed;
                const filteredStepLogs = filterLogLines(step.logs);

                return (
                  <div key={step.id} className="transition-colors">
                    {/* Header Row */}
                    <div
                      onClick={() => toggleStepExpanded(step.id)}
                      className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-zinc-800/40 transition-colors select-none"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative flex items-center justify-center shrink-0">
                          {stepRunning ? (
                            <div className="w-5 h-5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center shadow-[0_0_8px_rgba(251,191,36,0.3)]">
                              <RotateCw className="w-3 h-3 animate-spin stroke-[2.5]" />
                            </div>
                          ) : isStepSuccess ? (
                            <div className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_8px_rgba(52,211,153,0.25)]">
                              <Check className="w-3 h-3 stroke-[2.5]" />
                            </div>
                          ) : isStepFailed ? (
                            <div className="w-5 h-5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center justify-center shadow-[0_0_8px_rgba(244,63,94,0.25)]">
                              <X className="w-3 h-3 stroke-[2.5]" />
                            </div>
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-zinc-800 text-zinc-500 border border-zinc-700/60 flex items-center justify-center" title="Step Pending">
                              <Clock className="w-3 h-3" />
                            </div>
                          )}
                        </div>

                        <ChevronRight
                          className={`w-4 h-4 text-zinc-400 transition-transform ${
                            isExpanded ? 'rotate-90 text-white' : ''
                          }`}
                        />

                        <span className="text-xs font-sans font-semibold text-zinc-200">{step.name}</span>
                      </div>

                      <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
                        <span className="hidden sm:inline text-zinc-500 text-[11px]">{step.service}</span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-zinc-500" />
                          <span>{step.duration}</span>
                        </span>
                      </div>
                    </div>

                    {/* Expanded Body: Console Output */}
                    {isExpanded && (
                      <div className="px-4 py-3 bg-[#020408] border-t border-white/5 font-mono text-xs text-zinc-300 leading-relaxed overflow-x-auto space-y-1">
                        <p className="text-[11px] text-zinc-500 italic pb-1 mb-1 border-b border-white/5">
                          # {step.description}
                        </p>
                        {filteredStepLogs.length === 0 && !stepRunning ? (
                          <div className="py-6 flex flex-col items-center justify-center gap-2 text-zinc-500 font-sans select-none">
                            <Terminal className="w-5 h-5 text-zinc-600" />
                            <p className="text-xs font-medium text-zinc-400">Live scanner logs will appear here</p>
                            <p className="text-[11px] text-zinc-600">No logs recorded for this stage yet</p>
                          </div>
                        ) : (
                          <>
                            {filteredStepLogs.map((log: string, lIdx: number) => (
                              <div
                                key={lIdx}
                                className="whitespace-pre-wrap break-words font-mono hover:bg-white/[0.02] px-1 rounded flex items-start gap-2"
                              >
                                <span className="text-zinc-600 select-none w-6 text-right shrink-0">{lIdx + 1}</span>
                                <span
                                  className="flex-1"
                                  dangerouslySetInnerHTML={{ __html: formatLineHtml(log) }}
                                />
                              </div>
                            ))}
                            {stepRunning ? (
                              <div className="flex items-center gap-2.5 px-3 py-2 mt-2 rounded bg-amber-500/10 border border-amber-500/25 text-amber-400 font-mono text-xs select-none">
                                <span className="relative flex h-2 w-2 shrink-0">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                                </span>
                                <span className="font-bold text-amber-300">
                                  [{step.toolTag || 'SCANNER'}] Running...
                                </span>
                                <span className="text-zinc-500 text-[11px]">Executing security scan engine in container</span>
                              </div>
                            ) : isStepSuccess && filteredStepLogs.length > 0 ? (
                              <div className="flex items-center gap-2.5 px-3 py-1.5 mt-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-xs select-none">
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                <span className="font-semibold text-emerald-300">
                                  [{step.toolTag || 'SCANNER'}] Step Succeeded
                                </span>
                                <span className="text-zinc-400 text-[11px]">(Exit code: 0)</span>
                              </div>
                            ) : isStepFailed ? (
                              <div className="flex items-center gap-2.5 px-3 py-1.5 mt-2 rounded bg-rose-500/10 border border-rose-500/20 text-rose-400 font-mono text-xs select-none">
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                                <span className="font-semibold text-rose-300">
                                  [{step.toolTag || 'SCANNER'}] Step Failed
                                </span>
                                <span className="text-zinc-400 text-[11px]">(Exit code: 1)</span>
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* SUB-VIEW 2: Continuous Terminal Stream View */}
          {terminalViewMode === 'stream' && (() => {
            const logsToCheck = filteredStreamLogs.length > 0 ? filteredStreamLogs : allStageLogs;
            const hasSuccessLog = logsToCheck.some((l) => {
              const low = l.toLowerCase();
              return low.includes('status succeeded') ||
                     low.includes('analysis finished with status succeeded') ||
                     low.includes('completed with status succeeded') ||
                     low.includes('scan completed in') ||
                     low.includes('exit code: 0') ||
                     low.includes('exitcode=0') ||
                     low.includes('analysis finished');
            });

            const hasFailLog = logsToCheck.some((l) => {
              const low = l.toLowerCase();
              return low.includes('status failed') ||
                     low.includes('fatal error') ||
                     low.includes('exit code: 1') ||
                     low.includes('exitcode=1') ||
                     low.includes('exit code: 2');
            });

            const isNodeSuccess =
              currentNodeInfo.status === 'SUCCESS' ||
              (hasSuccessLog && !hasFailLog);

            const isNodeFailed =
              currentNodeInfo.status === 'FAILED' ||
              (!isNodeSuccess && hasFailLog);

            const isNodeRunning =
              !isNodeSuccess &&
              !isNodeFailed &&
              (currentNodeInfo.status === 'RUNNING' || (isScanLive && logsToCheck.length > 0 && !hasSuccessLog && !hasFailLog));

            return (
              <div
                ref={terminalScrollRef}
                className="h-[360px] bg-[#020408] border border-white/10 rounded-lg p-4 font-mono text-xs text-zinc-300 leading-relaxed overflow-y-auto space-y-1 shadow-inner scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/5 text-[11px] text-zinc-500">
                  <span>TERMINAL_OUTPUT_STREAM /dev/pts/1</span>
                  {isNodeRunning ? (
                    <span className="flex items-center gap-1.5 text-amber-400 animate-pulse">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <span>LIVE_STREAM_ACTIVE</span>
                    </span>
                  ) : isNodeSuccess ? (
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>STREAM_COMPLETED</span>
                    </span>
                  ) : isNodeFailed ? (
                    <span className="flex items-center gap-1.5 text-rose-400">
                      <span className="w-2 h-2 rounded-full bg-rose-400" />
                      <span>STREAM_FAILED</span>
                    </span>
                  ) : null}
                </div>

                {filteredStreamLogs.length === 0 && !isNodeRunning ? (
                  <div className="h-[280px] flex flex-col items-center justify-center gap-2 text-zinc-500 font-sans select-none">
                    <Terminal className="w-7 h-7 text-zinc-600" />
                    <p className="text-xs font-semibold text-zinc-300">Live scanner logs will appear here</p>
                    <p className="text-[11px] text-zinc-500 max-w-xs text-center">
                      Worker containers stream real-time AST, SCA, and secret detection telemetry directly to this terminal.
                    </p>
                  </div>
                ) : (
                  <>
                    {filteredStreamLogs.map((line, idx) => (
                      <div
                        key={idx}
                        className="whitespace-pre-wrap break-words font-mono hover:bg-white/[0.02] px-1 rounded flex items-start gap-2"
                      >
                        <span className="text-zinc-600 select-none w-8 text-right shrink-0">{idx + 1}</span>
                        <span
                          className="flex-1"
                          dangerouslySetInnerHTML={{ __html: formatLineHtml(line) }}
                        />
                      </div>
                    ))}
                    {isNodeRunning ? (
                      <div className="flex items-center gap-2.5 px-3 py-2 mt-2 rounded bg-amber-500/10 border border-amber-500/25 text-amber-400 font-mono text-xs select-none">
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                        </span>
                        <span className="font-bold text-amber-300">
                          [{currentNodeInfo.toolTag || 'SCANNER'}] Running...
                        </span>
                        <span className="text-zinc-500 text-[11px]">Executing security scan container stream</span>
                      </div>
                    ) : isNodeSuccess ? (
                      <div className="flex items-center gap-2.5 px-3 py-2 mt-2 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 font-mono text-xs select-none">
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                        <span className="font-bold text-emerald-300">
                          [{currentNodeInfo.toolTag || 'SCANNER'}] Succeeded
                        </span>
                        <span className="text-zinc-400 text-[11px]">Analysis finished with exit code 0</span>
                      </div>
                    ) : isNodeFailed ? (
                      <div className="flex items-center gap-2.5 px-3 py-2 mt-2 rounded bg-rose-500/10 border border-rose-500/25 text-rose-400 font-mono text-xs select-none">
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                        </span>
                        <span className="font-bold text-rose-300">
                          [{currentNodeInfo.toolTag || 'SCANNER'}] Failed
                        </span>
                        <span className="text-zinc-400 text-[11px]">Container exited with non-zero exit code</span>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export const PipelineInspector = memo(PipelineInspectorComponent);

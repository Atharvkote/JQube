import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Terminal,
  Search,
  Pause,
  Play,
  Copy,
  Download,
  ShieldCheck,
  Bot,
  FileText,
} from 'lucide-react';
import { SiVultr } from 'react-icons/si';
import { FaTrash } from 'react-icons/fa';
import type { FindingItem, ScanStage } from '../../types/scanQube.types';

interface ScanConsoleTerminalProps {
  activeTab: 'logs' | 'findings';
  setActiveTab: (tab: 'logs' | 'findings') => void;
  findings: FindingItem[];
  totalFindingsCount: number;
  filteredLogs: string[];
  isScanning: boolean;
  currentStage: ScanStage;
  logSearchQuery: string;
  setLogSearchQuery: (q: string) => void;
  logFilterLevel: 'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS';
  setLogFilterLevel: (level: 'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS') => void;
  isAutoScroll: boolean;
  setIsAutoScroll: (val: boolean) => void;
  onClearLogs: () => void;
  onCopyLogs: () => void;
  onDownloadLogs: () => void;
  onLoadScanDetails: () => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  getSeverityBadgeClass: (sev: string) => string;
  selectedQubeId?: string;
  activeJobId?: string | null;
}

export function ScanConsoleTerminal({
  activeTab,
  setActiveTab,
  findings,
  totalFindingsCount,
  filteredLogs,
  isScanning,
  currentStage,
  logSearchQuery,
  setLogSearchQuery,
  logFilterLevel,
  setLogFilterLevel,
  isAutoScroll,
  setIsAutoScroll,
  onClearLogs,
  onCopyLogs,
  onDownloadLogs,
  onLoadScanDetails,
  scrollRef,
  getSeverityBadgeClass,
  selectedQubeId,
  activeJobId,
}: ScanConsoleTerminalProps) {
  const navigate = useNavigate();

  return (
    <div className="lg:col-span-8 flex flex-col scrollbar-hide">
      {/* Outer Frame with line border */}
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
              <div className="flex items-center bg-[#0D1117] rounded-md p-0.5 border border-white/[0.06]">
                <button
                  onClick={() => setActiveTab('logs')}
                  className={`px-2.5 py-1 rounded cursor-pointer text-xs font-mono font-bold flex items-center gap-1.5 transition-all ${
                    activeTab === 'logs'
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
                    if (findings.length === 0) onLoadScanDetails();
                  }}
                  className={`px-2.5 py-1 rounded cursor-pointer text-xs font-mono font-bold flex items-center gap-1.5 transition-all ${
                    activeTab === 'findings'
                      ? 'bg-[#181E29] text-white shadow-sm border border-white/[0.08]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <SiVultr className="w-3 h-3 text-amber-400" />
                  <span>Findings ({findings.length > 0 ? findings.length : totalFindingsCount})</span>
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
                    className={`h-6 px-2 rounded text-[10px] font-mono font-semibold border flex items-center gap-1 transition-all ${
                      isAutoScroll
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-zinc-800/80 text-zinc-400 border-zinc-700'
                    }`}
                    title="Toggle Auto-Scroll Follow"
                  >
                    {isAutoScroll ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                    <span className="hidden md:inline">Follow</span>
                  </button>

                  {/* Clear Console */}
                  <button
                    onClick={onClearLogs}
                    className="h-6 px-2 rounded cursor-pointer text-[10px] font-mono text-zinc-400 hover:text-white bg-[#0D1017] border border-white/[0.08] hover:border-white/20 transition-all"
                    title="Clear console view"
                  >
                    <FaTrash className="w-3 h-3 text-red-400" />
                  </button>

                  {/* Copy output */}
                  <button
                    onClick={onCopyLogs}
                    className="h-6 px-2 rounded text-[10px] font-mono text-zinc-400 hover:text-white bg-[#0D1017] border border-white/[0.08] hover:border-white/20 transition-all"
                    title="Copy all output"
                  >
                    <Copy className="w-3 h-3" />
                  </button>

                  {/* Download logs */}
                  <button
                    onClick={onDownloadLogs}
                    className="h-6 px-2 rounded text-[10px] font-mono text-zinc-400 hover:text-white bg-[#0D1017] border border-white/[0.08] hover:border-white/20 transition-all"
                    title="Download raw log file"
                  >
                    <Download className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Content Viewport */}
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
            /* Findings Viewport */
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
                        <span className="text-xs font-mono font-bold text-white">{f.ruleId}</span>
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
                                qubeId: selectedQubeId,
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
              <span>
                Lines: <strong className="text-white">{filteredLogs.length}</strong>
              </span>
              <span>•</span>
              <span>
                Buffer: <strong className="text-emerald-400">HEALTHY</strong>
              </span>
              <span>•</span>
              <span>
                Stream: <strong className="text-white">{isScanning ? 'LIVE_SSE' : 'IDLE'}</strong>
              </span>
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
  );
}

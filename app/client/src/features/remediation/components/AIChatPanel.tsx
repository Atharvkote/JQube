import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  Zap,
  RotateCw,
  RefreshCw,
  Check,
  FileDiff,
  GitPullRequest,
  ExternalLink,
  Send,
  AlertTriangle,
  Terminal,
  ShieldCheck,
  Cpu,
  FileCode,
  ChevronDown,
  ArrowDown,
  Lock,
  Clock,
} from 'lucide-react';
import { FaGithub } from 'react-icons/fa';
import { StudioFile, ChatAuditMessage, isVerificationRejected } from '../types/remediation.types';

function getFileEmoji(path: string): string {
  if (path.endsWith('.py')) return '🐍';
  if (path.endsWith('.json') || path.endsWith('.yaml') || path.endsWith('.yml')) return '📦';
  if (path.endsWith('.ts') || path.endsWith('.tsx') || path.endsWith('.js') || path.endsWith('.jsx')) return '⚡';
  if (path.endsWith('.java')) return '☕';
  return '📄';
}

interface AIChatPanelProps {
  showCopilot: boolean;
  handleStartRemediation: () => void;
  isRemediatingAll: boolean;
  remediationStep: number;
  totalFindingsCount: number;
  patchedFilesCount: number;
  files: StudioFile[];
  setActiveFilePath: (path: string) => void;
  setViewMode: (mode: 'editor' | 'diff') => void;
  prCreatedUrl: string | null;
  handleCreatePullRequest: () => void;
  creatingPR: boolean;
  agentChat: ChatAuditMessage[];
  isPrompting: boolean;
  handleSendPrompt: (e: React.FormEvent) => void;
  agentPrompt: string;
  setAgentPrompt: (prompt: string) => void;
  activeFile?: StudioFile | null;
  handleSendToEvidenceGate?: (candidateId?: string) => void;
  isVerifyingGate?: boolean;
}

export const AIChatPanel: React.FC<AIChatPanelProps> = ({
  showCopilot,
  handleStartRemediation,
  isRemediatingAll,
  remediationStep,
  totalFindingsCount,
  patchedFilesCount,
  files,
  setActiveFilePath,
  setViewMode,
  prCreatedUrl,
  handleCreatePullRequest,
  creatingPR,
  handleSendToEvidenceGate,
  isVerifyingGate = false,
  agentChat,
  isPrompting,
  handleSendPrompt,
  agentPrompt,
  setAgentPrompt,
  activeFile,
}) => {
  const navigate = useNavigate();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [agentChat.length]);

  const handleScroll = () => {
    if (!chatScrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatScrollContainerRef.current;
    setShowScrollBottom(scrollHeight - scrollTop - clientHeight > 30);
  };

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  if (!showCopilot) return null;

  return (
    <div className="w-76 lg:w-88 bg-[#06080F] border-l border-zinc-800 flex flex-col shrink-0 transition-all">
      <div className="p-3 border-b border-zinc-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="relative">
              <div className="w-7 h-7 rounded-lg bg-[#141A26] border border-zinc-700 flex items-center justify-center text-white shadow-sm">
                <Bot className="w-4 h-4 text-zinc-200" />
              </div>
              <span className="w-2 h-2 rounded-full bg-emerald-400 border border-[#06080F] absolute -top-0.5 -right-0.5 animate-pulse" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-white font-sans">R-Agent Copilot</h3>
              <p className="text-[10px] text-zinc-400 font-mono">Autonomous Fix Engine</p>
            </div>
          </div>

          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            Online
          </span>
        </div>

        {/* Primary Action Button: Launch fix on ALL vulnerabilities at once */}
        <button
          onClick={handleStartRemediation}
          disabled={isRemediatingAll}
          className="w-full py-2.5 bg-gradient-to-r from-[#170E12] via-[#241117] to-[#170E12] hover:from-[#241117] hover:to-[#30141E] border border-rose-500/40 hover:border-rose-400 active:scale-[0.98] text-white font-semibold text-xs rounded-xl shadow-[0_0_15px_rgba(244,63,94,0.18)] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {isRemediatingAll ? (
            <>
              <RotateCw className="w-4 h-4 animate-spin text-rose-400" />
              <span>Remediating Repository ({remediationStep}/4)...</span>
            </>
          ) : (
            <>
              <Zap className="w-4 h-4 text-rose-400 fill-current" />
              <span>Start Repository Remediation</span>
            </>
          )}
        </button>
        <p className="text-[10px] text-zinc-500 font-sans text-center">
          Auto-extracts all {totalFindingsCount} findings &amp; synthesizes verified patches.
        </p>
      </div>

      {/* Activity Feed & Patches */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden p-3 space-y-3">
        {isRemediatingAll && (
          <div className="p-3 bg-[#0A0D15] border border-zinc-800 rounded-xl space-y-2">
            <span className="text-[10px] font-mono uppercase text-zinc-300 font-bold flex items-center gap-1.5">
              <RotateCw className="w-3 h-3 text-sky-400 animate-spin" />
              <span>Remediation Pipeline Active</span>
            </span>
            <div className="space-y-1.5 font-mono text-[11px]">
              <div className={`flex items-center gap-2 ${remediationStep >= 1 ? 'text-emerald-400' : 'text-zinc-600'}`}>
                <Check className="w-3.5 h-3.5" />
                <span>01 Finding Ingestion &amp; Scope</span>
              </div>
              <div className={`flex items-center gap-2 ${remediationStep >= 2 ? 'text-emerald-400' : 'text-zinc-600'}`}>
                <Check className="w-3.5 h-3.5" />
                <span>02 AST Analysis &amp; Dependency Graph</span>
              </div>
              <div className={`flex items-center gap-2 ${remediationStep >= 3 ? 'text-emerald-400' : 'text-zinc-600'}`}>
                <Check className="w-3.5 h-3.5" />
                <span>03 Secure Patch Code Synthesis</span>
              </div>
              <div className={`flex items-center gap-2 ${remediationStep >= 4 ? 'text-emerald-400' : 'text-zinc-600'}`}>
                <Check className="w-3.5 h-3.5" />
                <span>04 Evidence Gate Verification</span>
              </div>
            </div>
          </div>
        )}

        {patchedFilesCount > 0 && (() => {
          const patchedFiles = files.filter((f) => f.isPatched);
          const verifiedFiles = patchedFiles.filter((f) => f.verificationStatus === 'PASSED');
          const hasRejections = patchedFiles.some((f) => isVerificationRejected(f.verificationStatus));
          const isCurrentFileVerified = activeFile?.verificationStatus === 'PASSED';
          const isCurrentFileRejected = activeFile ? isVerificationRejected(activeFile.verificationStatus) : false;
          const isCurrentFileVerifying = activeFile?.verificationStatus === 'RUNNING' || activeFile?.verificationStatus === 'VERIFYING';

          return (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span>Generated Patches ({patchedFilesCount})</span>
                <span className={`text-[10px] font-mono font-bold ${
                  verifiedFiles.length === patchedFilesCount && patchedFilesCount > 0
                    ? 'text-emerald-400'
                    : hasRejections
                    ? 'text-rose-400'
                    : 'text-zinc-400'
                }`}>
                  {verifiedFiles.length}/{patchedFilesCount} Verified
                </span>
              </div>

              {patchedFiles.map((file) => {
                const isFileVerified = file.verificationStatus === 'PASSED';
                const isFileRejected = isVerificationRejected(file.verificationStatus);
                const isFileVerifying = file.verificationStatus === 'RUNNING' || file.verificationStatus === 'VERIFYING';

                return (
                  <div
                    key={file.path}
                    className={`p-3 bg-[#090C14] border rounded-xl transition-all space-y-2 shadow-sm ${
                      isFileRejected
                        ? 'border-rose-900/50 hover:border-rose-700/60'
                        : isFileVerified
                        ? 'border-emerald-900/40 hover:border-emerald-700/50'
                        : 'border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white font-mono truncate block">
                          {file.name}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-sans block truncate">
                          Fixed: {file.findings[0]?.ruleId || 'Security Flaw'}
                        </span>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                        isFileVerified
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : isFileRejected
                          ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                          : isFileVerifying
                          ? 'bg-sky-500/10 text-sky-400 border border-sky-500/30 animate-pulse'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}>
                        {isFileVerified ? 'VERIFIED' : isFileRejected ? 'BLOCKED' : isFileVerifying ? 'VERIFYING' : 'NOT VERIFIED'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-zinc-800/80 text-[11px] font-mono">
                      <button
                        onClick={() => {
                          setActiveFilePath(file.path);
                          setViewMode('diff');
                        }}
                        className="text-zinc-300 hover:text-white hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <FileDiff className="w-3 h-3 text-[#FF3B3B]" />
                        <span>Review Diff</span>
                      </button>
                      {isFileVerified ? (
                        <span className="text-emerald-400 flex items-center gap-1 text-[10px]">
                          <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span>Evidence Gate: PASSED</span>
                        </span>
                      ) : isFileRejected ? (
                        <span className="text-rose-400 flex items-center gap-1 font-semibold text-[10px]">
                          <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                          <span>Evidence Gate: REJECTED</span>
                        </span>
                      ) : isFileVerifying ? (
                        <span className="text-sky-400 flex items-center gap-1 text-[10px]">
                          <RefreshCw className="w-3 h-3 text-sky-400 animate-spin shrink-0" />
                          <span>Evidence Gate: VERIFYING...</span>
                        </span>
                      ) : (
                        <span className="text-zinc-500 flex items-center gap-1 text-[10px]">
                          <Clock className="w-3 h-3 text-zinc-500 shrink-0" />
                          <span>Evidence Gate: PENDING</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="pt-2">
                {prCreatedUrl ? (
                  <a
                    href={prCreatedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 bg-[#161B22] hover:bg-[#1F2633] border border-zinc-700 hover:border-zinc-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-md font-mono"
                  >
                    <FaGithub className="w-4 h-4 text-white" />
                    <span>View Pull Request on GitHub</span>
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                  </a>
                ) : isVerifyingGate || isCurrentFileVerifying ? (
                  <button
                    disabled
                    className="w-full py-2.5 bg-zinc-900 border border-zinc-800 text-zinc-400 rounded-xl text-xs font-bold font-mono flex items-center justify-center gap-2 cursor-wait"
                  >
                    <RefreshCw className="w-4 h-4 text-[#FF3B3B] animate-spin" />
                    <span>Evidence Gate: Verifying Checks...</span>
                  </button>
                ) : isCurrentFileVerified ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-[11px] font-mono">
                      <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Evidence Gate: Verified (PASSED)
                      </span>
                      {activeFile?.candidateId && (
                        <button
                          onClick={() => navigate(`/evidence-gate/${activeFile.candidateId}`)}
                          className="text-xs text-emerald-300 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          Inspect Proof
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <button
                      onClick={handleCreatePullRequest}
                      disabled={creatingPR}
                      className="w-full py-2.5 bg-gradient-to-r from-[#FF3B3B] to-[#D92B2B] hover:from-[#E02424] hover:to-[#B91C1C] text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#FF3B3B]/20 font-sans cursor-pointer disabled:opacity-50"
                    >
                      <GitPullRequest className="w-4 h-4 text-white" />
                      <span>{creatingPR ? 'Creating PR...' : 'Create GitHub Pull Request'}</span>
                    </button>
                  </div>
                ) : isCurrentFileRejected ? (
                  <div className="space-y-2">
                    {activeFile?.candidateId && (
                      <button
                        onClick={() => navigate(`/evidence-gate/${activeFile.candidateId}`)}
                        className="w-full py-2 bg-[#161B22] hover:bg-[#1C2330] border border-rose-500/40 text-rose-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 font-mono cursor-pointer"
                      >
                        <AlertTriangle className="w-4 h-4 text-rose-400" />
                        <span>Inspect Failures in Evidence Gate</span>
                        <ExternalLink className="w-3.5 h-3.5 text-rose-400" />
                      </button>
                    )}
                    <button
                      disabled
                      className="w-full py-2 bg-rose-950/20 border border-rose-900/40 text-rose-400/60 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-not-allowed font-sans"
                      title="Evidence Gate rejected candidate patch. Resolve issues to unlock PR delivery."
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>PR Delivery Blocked by Gate</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <button
                      onClick={() => handleSendToEvidenceGate && handleSendToEvidenceGate()}
                      disabled={isVerifyingGate || !activeFile?.candidateId}
                      className="w-full py-2.5 bg-gradient-to-r from-[#FF3B3B] to-[#D92B2B] hover:from-[#E02424] hover:to-[#B91C1C] text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#FF3B3B]/20 font-mono cursor-pointer disabled:opacity-50"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Send Patch to Evidence Gate</span>
                    </button>
                    {activeFile?.candidateId && (
                      <button
                        onClick={() => navigate(`/evidence-gate/${activeFile.candidateId}`)}
                        className="w-full py-2 bg-[#121622] hover:bg-[#181F2E] border border-zinc-800 hover:border-zinc-700 text-zinc-300 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 font-mono cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Inspect in Evidence Gate</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Agent Chat & Live Action Stream Feed */}
        <div className="space-y-2 pt-2.5 border-t border-zinc-800">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold flex items-center gap-1.5">
              <Terminal className="w-3 h-3 text-[#FF3B3B]" />
              Agent Dialogue &amp; Live Audit Stream
            </span>
            <span className="text-[9px] font-mono text-zinc-600">{agentChat.length} events</span>
          </div>

          <div className="relative">
            <div
              ref={chatScrollContainerRef}
              onScroll={handleScroll}
              className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            >
              {agentChat.map((msg, i) => {
                if (msg.role === 'action') {
                  const text = msg.text || '';
                  const isRan = text.startsWith('Ran ');
                  const isAnalyzed = text.startsWith('Analyzed ') || text.startsWith('Inspected ');
                  const isEdited = text.startsWith('Edited ');

                  if (isRan) {
                    return (
                      <div
                        key={i}
                        className="py-1 px-1.5 text-xs font-mono text-zinc-400 hover:text-zinc-200 transition-colors flex items-center justify-between"
                      >
                        <div className="truncate">
                          <span>{text}</span>
                          {msg.exitCode !== undefined ? (
                            <>
                              <span className="text-zinc-600"> · </span>
                              <span className={msg.exitCode === 0 ? 'text-zinc-400' : 'text-zinc-400'}>
                                Exited with code {msg.exitCode} &gt;
                              </span>
                            </>
                          ) : (
                            <span className="text-zinc-500"> &gt;</span>
                          )}
                        </div>
                      </div>
                    );
                  }

                  if (isAnalyzed) {
                    const match = text.match(/^(?:Analyzed|Inspected)\s+([^\s#]+)(?:\s+(#L[0-9\-]+))?/);
                    const filename = match ? match[1] : text.replace(/^(?:Analyzed|Inspected)\s+/, '');
                    const lineRange = match && match[2] ? match[2] : '';
                    const emoji = getFileEmoji(filename);

                    return (
                      <div
                        key={i}
                        className="py-1 px-1.5 text-xs font-mono text-zinc-400 flex items-center gap-1.5 truncate"
                      >
                        <span>Analyzed</span>
                        <span className="shrink-0">{emoji}</span>
                        <span className="text-zinc-200 font-semibold truncate">{filename}</span>
                        {lineRange && <span className="text-zinc-500 shrink-0">{lineRange}</span>}
                      </div>
                    );
                  }

                  if (isEdited) {
                    const filename = text.replace(/^Edited\s+/, '').trim();
                    const emoji = getFileEmoji(filename);
                    const add = msg.diffStats?.add ?? 1;
                    const del = msg.diffStats?.del ?? 1;

                    return (
                      <div
                        key={i}
                        className="py-1 px-1.5 text-xs font-mono text-zinc-400 flex items-center gap-1.5 truncate"
                      >
                        <span>Edited</span>
                        <span className="shrink-0">{emoji}</span>
                        <span className="text-zinc-200 font-semibold truncate">{filename}</span>
                        <span className="text-emerald-400 font-semibold shrink-0">+{add}</span>
                        <span className="text-rose-400 font-semibold shrink-0">-{del}</span>
                      </div>
                    );
                  }

                  const isFail = (msg.exitCode !== undefined && msg.exitCode !== 0) || msg.text?.includes('REJECTED') || msg.text?.includes('FAILED');
                  return (
                    <div
                      key={i}
                      className={`py-1.5 px-2.5 rounded-lg border text-xs font-mono flex items-center justify-between ${
                        isFail
                          ? 'bg-rose-950/20 border-rose-900/40 text-rose-300'
                          : 'bg-[#0A0D14] border-white/5 text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {msg.actionType === 'engine' && <Cpu className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        {msg.actionType === 'verify' && (
                          isFail
                            ? <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            : <ShieldCheck className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
                        )}
                        <span className="truncate text-[11px]">{msg.text}</span>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={i}
                    className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#151B28] text-white ml-4 border border-zinc-700 font-sans'
                        : 'bg-[#0B0E17] text-zinc-300 mr-2 border border-zinc-800 font-sans'
                    }`}
                  >
                    <div className="text-[9px] font-mono text-zinc-500 mb-1">
                      {msg.role === 'user' ? 'You' : 'R-Agent'} • {msg.time}
                    </div>
                    <div>{msg.text}</div>
                  </div>
                );
              })}
              {isPrompting && (
                <div className="p-2.5 rounded-xl bg-[#0B0E17] text-xs text-zinc-400 font-mono flex items-center gap-2">
                  <RotateCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  <span>R-Agent is synthesizing response...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {showScrollBottom && (
              <button
                onClick={scrollToBottom}
                className="absolute bottom-2 left-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-zinc-800/90 hover:bg-zinc-700 border border-white/10 shadow-xl flex items-center justify-center text-zinc-300 hover:text-white transition-all cursor-pointer z-10"
                title="Scroll to bottom"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Agent Input Bar */}
      <form onSubmit={handleSendPrompt} className="p-3 border-t border-zinc-800 bg-[#05070D]">
        <div className="relative">
          <input
            type="text"
            placeholder="Ask R-Agent to refine patch..."
            value={agentPrompt}
            onChange={(e) => setAgentPrompt(e.target.value)}
            className="w-full pl-3.5 pr-9 py-2 bg-[#090C14] border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 font-sans"
          />
          <button
            type="submit"
            disabled={!agentPrompt.trim()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-white disabled:opacity-30 transition-all cursor-pointer"
          >
            <Send className="w-3 h-3" />
          </button>
        </div>
      </form>
    </div>
  );
};

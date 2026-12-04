import React from 'react';
import { GitBranch, GitCommit, FileCode, CheckCircle2, XCircle, RefreshCw, Clock, ExternalLink } from 'lucide-react';
import type { RemediationCandidate } from '@/features/remediation/services/remediation.service';

interface EvidenceCandidateSelectorProps {
  candidates: RemediationCandidate[];
  selectedCandidateId: string;
  onSelectCandidateId: (id: string) => void;
  selectedCandidate: RemediationCandidate | null;
  onViewDiff?: () => void;
}

export function EvidenceCandidateSelector({
  candidates,
  selectedCandidateId,
  onSelectCandidateId,
  selectedCandidate,
  onViewDiff,
}: EvidenceCandidateSelectorProps) {
  const isPassed = selectedCandidate?.verificationStatus === 'PASSED';
  const isFailed = selectedCandidate?.verificationStatus === 'FAILED' || selectedCandidate?.verificationStatus === 'BLOCKED';
  const isRunning = selectedCandidate?.verificationStatus === 'RUNNING' || (selectedCandidate?.verificationStatus as string) === 'VERIFYING';

  return (
    <div className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-5 shadow-xl space-y-4">
      {/* Top Bar: Repository, Commit, Branch, Change Set Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#FF3B3B]" />
            <span className="text-sm font-bold text-white font-mono">
              {selectedCandidate?.qubeName || 'Repository Commit'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#161B22] border border-zinc-800 rounded-lg text-xs font-mono text-zinc-300">
            <GitCommit className="w-3.5 h-3.5 text-zinc-400" />
            <span>Commit:</span>
            <strong className="text-white">
              {selectedCandidate?.baseCommitSha ? selectedCandidate.baseCommitSha.substring(0, 8) : 'HEAD'}
            </strong>
          </div>

          <span className="text-xs font-mono text-zinc-500">
            ({selectedCandidate?.branchName || 'main'})
          </span>

          {candidates.length > 1 && (
            <select
              value={selectedCandidateId}
              onChange={(e) => onSelectCandidateId(e.target.value)}
              className="px-3 py-1 bg-[#161B22] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-200 focus:outline-none focus:border-rose-500 max-w-xs truncate cursor-pointer"
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  commit: {c.baseCommitSha ? c.baseCommitSha.substring(0, 7) : 'HEAD'} • {c.filePath} ({c.verificationStatus})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Final Verdict Banner */}
        <div className="flex items-center gap-2 self-start lg:self-auto">
          <span className="text-xs font-mono text-zinc-500 font-bold uppercase tracking-wider">
            Verification Verdict:
          </span>
          {isPassed ? (
            <span className="px-3 py-1 rounded-xl text-xs font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5 shadow-sm">
              <CheckCircle2 className="w-3.5 h-3.5" />
              VERDICT: PASSED
            </span>
          ) : isFailed ? (
            <span className="px-3 py-1 rounded-xl text-xs font-mono font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center gap-1.5 shadow-sm">
              <XCircle className="w-3.5 h-3.5" />
              VERDICT: FAILED
            </span>
          ) : isRunning ? (
            <span className="px-3 py-1 rounded-xl text-xs font-mono font-bold bg-sky-500/20 text-sky-400 border border-sky-500/30 animate-pulse flex items-center gap-1.5 shadow-sm">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              VERIFYING GATES...
            </span>
          ) : (
            <span className="px-3 py-1 rounded-xl text-xs font-mono font-bold bg-zinc-800 text-zinc-400 border border-zinc-700 flex items-center gap-1.5 shadow-sm">
              <Clock className="w-3.5 h-3.5 text-zinc-500" />
              VERDICT: NOT_RUN
            </span>
          )}
        </div>
      </div>

      {/* Changed Files on that Changed Repo */}
      <div className="pt-3 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-2.5">
          <span className="text-zinc-500 font-bold uppercase tracking-wider text-[11px]">
            Changed Files:
          </span>
          <div className="flex items-center gap-2 px-2.5 py-1 bg-[#161B22] border border-zinc-800 rounded-lg">
            <FileCode className="w-4 h-4 text-[#FF3B3B] shrink-0" />
            <span className="text-zinc-200 font-semibold">
              {selectedCandidate?.filePath || 'pnpm-lock.yaml'}
            </span>
            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
              MODIFIED
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-zinc-400">
          <span>
            Patch Hash: <strong className="text-zinc-200">{selectedCandidate?.patchHash ? selectedCandidate.patchHash.substring(0, 12) + '...' : 'Awaiting seal'}</strong>
          </span>
          {onViewDiff && (
            <button
              onClick={onViewDiff}
              className="text-xs text-zinc-300 hover:text-white hover:underline flex items-center gap-1 cursor-pointer font-bold"
            >
              <span>Inspect Unified Diff</span>
              <ExternalLink className="w-3 h-3 text-[#FF3B3B]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

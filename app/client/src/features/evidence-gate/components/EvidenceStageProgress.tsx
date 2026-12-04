import React from 'react';

interface VerificationCheckItem {
  id: string;
  number: string;
  title: string;
  service: string;
  status: string;
  duration: string;
  exitCode: number;
  description: string;
  assertion: string;
}

interface EvidenceStageProgressProps {
  isVerified: boolean;
  checks: VerificationCheckItem[];
  selectedCheckId: string;
  onSelectCheckId: (id: string) => void;
}

export function EvidenceStageProgress({
  isVerified,
  checks,
  selectedCheckId,
  onSelectCheckId,
}: EvidenceStageProgressProps) {
  const passedCount = checks.filter((c) => c.status === 'PASSED').length;
  const failedCount = checks.filter((c) => c.status === 'FAILED' || c.status === 'BLOCKED').length;
  const isRunning = checks.some((c) => c.status === 'RUNNING');

  return (
    <div className="bg-[#0D1117] border border-zinc-800 p-5 rounded-2xl shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-400">
          Verification Pipeline Gate Stages
        </span>
        <span className={`text-xs font-mono font-bold ${
          isVerified ? 'text-emerald-400' : failedCount > 0 ? 'text-rose-400' : isRunning ? 'text-amber-400 animate-pulse' : 'text-zinc-400'
        }`}>
          {isVerified ? `${passedCount} of ${checks.length} Checks Passed (100%)` : isRunning ? `Executing Checks... (${passedCount}/${checks.length} Complete)` : `${passedCount}/${checks.length} Checks Passed`}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {checks.map((chk) => {
          const isPassed = chk.status === 'PASSED';
          const isFailed = chk.status === 'FAILED' || chk.status === 'BLOCKED';
          const isChkRunning = chk.status === 'RUNNING';
          const isNotConfigured = chk.status === 'NOT_CONFIGURED';
          const isSelected = selectedCheckId === chk.id;

          return (
            <div
              key={chk.id}
              onClick={() => onSelectCheckId(chk.id)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#161B22] border-zinc-500 ring-1 ring-zinc-500/30'
                  : isFailed
                  ? 'bg-[#161B22]/70 border-rose-900/50 hover:border-rose-700/60'
                  : isChkRunning
                  ? 'bg-[#161B22]/70 border-amber-500/60 hover:border-amber-400 ring-1 ring-amber-500/30'
                  : isPassed
                  ? 'bg-[#161B22]/70 border-zinc-700 hover:border-zinc-500'
                  : 'bg-[#161B22]/40 border-zinc-800 opacity-60 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-mono font-bold text-zinc-500">{chk.number}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                    isPassed
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : isFailed
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      : isChkRunning
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse'
                      : isNotConfigured
                      ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}
                >
                  {chk.status}
                </span>
              </div>
              <h3 className="text-xs font-mono font-bold text-zinc-200 truncate">{chk.title}</h3>
              <div className="text-[10px] font-mono text-zinc-500 truncate mt-0.5">
                {chk.service}
              </div>
              <div className="mt-2 pt-2 border-t border-zinc-800/80 flex items-center justify-between text-[10px] font-mono text-zinc-400">
                <span>{chk.duration}</span>
                <span className={isFailed || (chk.exitCode !== 0 && chk.status !== 'NOT_RUN' && !isNotConfigured && !isChkRunning) ? 'text-rose-400 font-bold' : isChkRunning ? 'text-amber-400 font-bold' : 'text-zinc-400'}>
                  {chk.status === 'NOT_RUN' ? 'Exit: -' : isChkRunning ? 'Running...' : `Exit: ${chk.exitCode != null ? chk.exitCode : 0}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

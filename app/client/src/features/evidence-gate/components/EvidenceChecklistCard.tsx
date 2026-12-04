import React from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Clock, HelpCircle, Award, Copy } from 'lucide-react';

interface VerificationCheckItem {
  id: string;
  number: string;
  title: string;
  status?: string;
  description: string;
  assertion: string;
}

interface EvidenceChecklistCardProps {
  checks: VerificationCheckItem[];
  selectedCheckId: string;
  onSelectCheckId: (id: string) => void;
  patchHash?: string;
  onCopyHash: (hash: string, label: string) => void;
}

export function EvidenceChecklistCard({
  checks,
  selectedCheckId,
  onSelectCheckId,
  patchHash,
  onCopyHash,
}: EvidenceChecklistCardProps) {
  const displayHash = patchHash || 'Awaiting verification seal generation';

  return (
    <div className="lg:col-span-1 space-y-4">
      <div className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-5 shadow-xl space-y-4">
        <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#FF3B3B]" />
          <span>Evidence Checklist &amp; Invariants</span>
        </h2>

        <div className="space-y-3">
          {checks.map((chk) => {
            const isPassed = chk.status === 'PASSED';
            const isFailed = chk.status === 'FAILED' || chk.status === 'BLOCKED';
            const isNotConfigured = chk.status === 'NOT_CONFIGURED';

            return (
              <div
                key={chk.id}
                onClick={() => onSelectCheckId(chk.id)}
                className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  selectedCheckId === chk.id
                    ? 'bg-[#161B22] border-zinc-500 ring-1 ring-zinc-500/30'
                    : 'bg-[#161B22]/60 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-zinc-200">{chk.title}</span>
                  {isPassed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : isFailed ? (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : isNotConfigured ? (
                    <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-zinc-500 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] font-mono text-zinc-400 mt-1 leading-relaxed">
                  {chk.description}
                </p>
                <div className={`mt-2.5 p-2 bg-[#0D1117] rounded-lg border text-[10px] font-mono ${
                  isPassed
                    ? 'border-emerald-500/20 text-emerald-300'
                    : isFailed
                    ? 'border-rose-500/20 text-rose-300'
                    : 'border-zinc-800 text-zinc-400'
                }`}>
                  <span className="text-zinc-500 font-bold mr-1">ASSERTION:</span>
                  <span>{chk.assertion}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cryptographic Seal Badge Card */}
      <div className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-5 shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono font-bold text-zinc-200 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#FF3B3B]" />
            <span>Cryptographic SHA-256 Seal</span>
          </span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
            patchHash ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
          }`}>
            {patchHash ? 'IMMUTABLE' : 'PENDING'}
          </span>
        </div>

        <p className="text-[11px] font-mono text-zinc-400 leading-relaxed">
          Tamper-proof hash binding candidate ID, base commit, unified diff, and scanner execution proofs:
        </p>

        <div className="p-2.5 bg-[#161B22] rounded-lg border border-zinc-800 font-mono text-[11px] text-zinc-300 break-all select-all flex items-center justify-between gap-2">
          <span className={patchHash ? 'text-zinc-200 truncate' : 'text-zinc-500 truncate italic'}>
            {displayHash}
          </span>
          {patchHash && (
            <button
              onClick={() => onCopyHash(patchHash, 'Patch Hash')}
              className="text-zinc-400 hover:text-white shrink-0 p-1"
              title="Copy Hash"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

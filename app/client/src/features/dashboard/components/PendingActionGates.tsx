import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import type { RemediationCandidate } from '@/features/remediation/services/remediation.service';

interface PendingActionGatesProps {
  pendingApprovals: RemediationCandidate[];
  failedVerificationItems: RemediationCandidate[];
}

export function PendingActionGates({
  pendingApprovals,
  failedVerificationItems,
}: PendingActionGatesProps) {
  const totalGates = pendingApprovals.length + failedVerificationItems.length;

  return (
    <div className="bg-[#121620]/90 border border-[#FF3B3B]/25 rounded-2xl p-5 shadow-xl backdrop-blur-xl space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-white/10">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400 font-mono">
          <AlertTriangle className="w-4 h-4" />
          <span>Pending Action Gates ({totalGates})</span>
        </div>
        <Link
          to="/evidence-gate"
          className="text-[10px] font-mono text-[#FF3B3B] hover:underline"
        >
          Evidence Studio &rarr;
        </Link>
      </div>

      <div className="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar">
        {/* Pending Approvals */}
        {pendingApprovals.map((candidate) => (
          <div
            key={candidate.id}
            className="p-3 bg-[#0A0D13] border border-amber-500/20 rounded-xl flex items-center justify-between"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  REQUIRES REVIEW
                </span>
                <span className="text-xs font-bold text-white font-sans">
                  {candidate.findingTitle || 'Candidate Patch'}
                </span>
              </div>
              <div className="text-[10px] font-mono text-[#71717A] mt-1">
                SHA-256: {candidate.patchHash ? candidate.patchHash.substring(0, 12) + '...' : 'Calculated'}
              </div>
            </div>

            <Link
              to="/evidence-gate"
              className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-mono font-bold rounded-lg transition-colors"
            >
              Authorize
            </Link>
          </div>
        ))}

        {/* Failed Verifications */}
        {failedVerificationItems.map((candidate) => (
          <div
            key={candidate.id}
            className="p-3 bg-[#0A0D13] border border-rose-500/20 rounded-xl flex items-center justify-between"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                  GATE FAILED
                </span>
                <span className="text-xs font-bold text-white font-sans">
                  {candidate.findingTitle || 'Candidate Patch'}
                </span>
              </div>
              <div className="text-[10px] font-mono text-[#71717A] mt-1">
                Verification checks failed on candidate #{candidate.id.substring(0, 8)}
              </div>
            </div>

            <Link
              to="/remediation/campaigns"
              className="px-3 py-1 bg-[#121620] hover:bg-[#FF3B3B] text-white border border-rose-500/30 text-[11px] font-mono font-bold rounded-lg transition-colors"
            >
              Edit Code
            </Link>
          </div>
        ))}

        {pendingApprovals.length === 0 && failedVerificationItems.length === 0 && (
          <div className="py-12 text-center text-xs text-emerald-400 font-mono">
            ✓ All gates cleared. No pending authorizations or failed checks.
          </div>
        )}
      </div>
    </div>
  );
}

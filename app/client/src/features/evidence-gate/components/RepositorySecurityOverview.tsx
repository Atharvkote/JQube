import React from 'react';
import { ShieldCheck, AlertTriangle, XCircle, RefreshCw, CheckCircle2, Lock, FileCheck } from 'lucide-react';

interface RepositorySecurityOverviewProps {
  totalFindings: number;
  verifiedCount: number;
  failedCount: number;
  newCount: number;
  reopenedCount: number;
  coveragePercent: number;
  gateStatus: 'PASSED' | 'FAILED' | 'INCOMPLETE' | 'BLOCKED' | 'REQUIRES_REVIEW' | 'EXPIRED' | 'ACCEPTED' | 'REJECTED' | 'REQUIRES_HUMAN_REVIEW' | 'RUNNING' | 'PENDING';
  activePolicyName?: string;
  onRefresh?: () => void;
}

export const RepositorySecurityOverview: React.FC<RepositorySecurityOverviewProps> = ({
  totalFindings,
  verifiedCount,
  failedCount,
  newCount,
  reopenedCount,
  coveragePercent,
  gateStatus,
  activePolicyName = 'Enterprise Strict Policy v1.0.0',
  onRefresh,
}) => {
  const getGateBadge = () => {
    switch (gateStatus) {
      case 'PASSED':
      case 'ACCEPTED':
        return {
          bg: 'bg-emerald-950/40 text-emerald-400 border-emerald-500/30',
          icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
          label: 'EVIDENCE GATE PASSED',
          desc: 'All security verification requirements satisfied & cryptographic proof sealed.',
        };
      case 'FAILED':
      case 'REJECTED':
        return {
          bg: 'bg-rose-950/40 text-rose-400 border-rose-500/30',
          icon: <XCircle className="w-5 h-5 text-rose-400" />,
          label: 'EVIDENCE GATE FAILED',
          desc: 'Target vulnerability remains unmitigated or security regressions detected.',
        };
      case 'REQUIRES_REVIEW':
      case 'REQUIRES_HUMAN_REVIEW':
        return {
          bg: 'bg-amber-950/40 text-amber-400 border-amber-500/30',
          icon: <Lock className="w-5 h-5 text-amber-400" />,
          label: 'AWAITING HUMAN REVIEW',
          desc: 'Automated verification clean. Authorized security engineer review required.',
        };
      case 'INCOMPLETE':
        return {
          bg: 'bg-zinc-900/80 text-zinc-300 border-zinc-700/50',
          icon: <FileCheck className="w-5 h-5 text-zinc-400" />,
          label: 'EVIDENCE INCOMPLETE',
          desc: 'Mandatory verification checks or build records have not yet been submitted.',
        };
      case 'EXPIRED':
        return {
          bg: 'bg-purple-950/40 text-purple-400 border-purple-500/30',
          icon: <AlertTriangle className="w-5 h-5 text-purple-400" />,
          label: 'EVIDENCE EXPIRED',
          desc: 'Verification proof exceeds policy expiry window. Re-verification mandatory.',
        };
      case 'BLOCKED':
      default:
        return {
          bg: 'bg-rose-950/40 text-rose-400 border-rose-500/30',
          icon: <XCircle className="w-5 h-5 text-rose-400" />,
          label: 'EVIDENCE GATE BLOCKED',
          desc: 'Execution blocked due to integrity violation or environment constraint.',
        };
    }
  };

  const badge = getGateBadge();

  return (
    <div className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Repository Security Governance
            </span>
            <span className="text-zinc-600">•</span>
            <span className="text-xs font-mono text-zinc-300 font-medium">{activePolicyName}</span>
          </div>
          <h2 className="text-xl font-bold text-white mt-1">Verification &amp; Evidence Gate Overview</h2>
        </div>

        <div className="flex items-center gap-3">
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="p-2 text-zinc-400 hover:text-white bg-zinc-800/60 hover:bg-zinc-800 border border-zinc-700/60 rounded-lg transition-all cursor-pointer"
              title="Refresh governance metrics"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
          <div className={`flex items-center gap-2.5 px-4 py-2 rounded-xl border text-sm font-semibold ${badge.bg}`}>
            {badge.icon}
            <div>
              <div className="font-mono tracking-wide">{badge.label}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="text-xs text-zinc-400 -mt-2">{badge.desc}</div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-3.5">
          <div className="text-xs font-mono text-zinc-400 uppercase">Total Findings</div>
          <div className="text-2xl font-bold text-white mt-1">{totalFindings}</div>
        </div>

        <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-3.5">
          <div className="text-xs font-mono text-emerald-400 uppercase flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Verified Fixed
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{verifiedCount}</div>
        </div>

        <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-3.5">
          <div className="text-xs font-mono text-rose-400 uppercase flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5" /> Failed Gate
          </div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{failedCount}</div>
        </div>

        <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-3.5">
          <div className="text-xs font-mono text-zinc-300 uppercase flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-zinc-400" /> New Findings
          </div>
          <div className="text-2xl font-bold text-zinc-200 mt-1">{newCount}</div>
        </div>

        <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-3.5">
          <div className="text-xs font-mono text-amber-400 uppercase flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Reopened
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{reopenedCount}</div>
        </div>

        <div className="bg-[#161B22] border border-zinc-800 rounded-xl p-3.5">
          <div className="text-xs font-mono text-zinc-400 uppercase">Verification Rate</div>
          <div className="text-2xl font-bold text-white mt-1">{Math.round(coveragePercent)}%</div>
        </div>
      </div>
    </div>
  );
};

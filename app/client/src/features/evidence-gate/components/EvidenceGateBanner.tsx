import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, RefreshCw, ShieldCheck, GitPullRequest } from 'lucide-react';
import type { RemediationCandidate } from '@/features/remediation/services/remediation.service';

interface EvidenceGateBannerProps {
  isVerified: boolean;
  isApproved: boolean;
  selectedCandidate: RemediationCandidate | null;
  isVerifying: boolean;
  onRunVerification: () => void;
  onOpenApproval: () => void;
}

export function EvidenceGateBanner({
  isVerified,
  isApproved,
  selectedCandidate,
  isVerifying,
  onRunVerification,
  onOpenApproval,
}: EvidenceGateBannerProps) {
  return (
    <div className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-6 shadow-2xl relative overflow-hidden">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-zinc-800/80 border border-zinc-700 text-[10px] font-black uppercase tracking-wider text-zinc-300 font-mono">
              <Lock className="w-3.5 h-3.5 text-[#FF3B3B]" />
              <span>Evidence Gate Policy Engine v1.0.0</span>
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                isVerified
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : selectedCandidate?.verificationStatus === 'RUNNING'
                  ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30 animate-pulse'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}
            >
              {isVerified ? 'POLICY VERIFIED' : selectedCandidate?.verificationStatus || 'NOT_RUN'}
            </span>
            {isApproved && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                DUAL-CONTROL APPROVED
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight flex items-center gap-3">
            <span>Evidence Gate Release &amp; Verification Studio</span>
          </h1>
          <p className="text-xs text-zinc-400 font-mono max-w-3xl leading-relaxed">
            Every candidate code patch must pass 4 independent verification checks inside an isolated container sandbox before it is authorized for human sign-off or automated GitHub delivery.
          </p>
        </div>

        {/* Action Suite */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={onRunVerification}
            disabled={isVerifying || !selectedCandidate}
            className="px-5 py-2.5 bg-gradient-to-r from-[#FF3B3B] to-[#D92B2B] hover:brightness-110 text-white rounded-xl text-xs font-bold font-mono transition-all shadow-lg shadow-[#FF3B3B]/25 flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
            <span>{isVerifying ? 'Executing Sandbox Checks...' : 'Run 4-Stage Verification'}</span>
          </button>

          {isVerified && !isApproved && (
            <button
              onClick={onOpenApproval}
              className="px-5 py-2.5 bg-[#161B22] hover:bg-[#1F2633] border border-zinc-700 text-white rounded-xl text-xs font-bold font-mono transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#FF3B3B]" />
              <span>Dual-Control Sign-Off</span>
            </button>
          )}

          {isApproved && (
            <Link
              to="/pull-requests"
              className="px-5 py-2.5 bg-[#161B22] hover:bg-[#1F2633] border border-zinc-700 hover:border-zinc-500 text-white rounded-xl text-xs font-bold font-mono transition-all shadow-md flex items-center gap-2"
            >
              <GitPullRequest className="w-4 h-4 text-zinc-300" />
              <span>Deliver Pull Request</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

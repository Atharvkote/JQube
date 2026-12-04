import React from 'react';
import { FolderGit2, ShieldCheck, AlertCircle, ShieldAlert } from 'lucide-react';

interface RepositoriesMetricsProps {
  qubesCount: number;
  completedScansCount: number;
  totalFindingsCount: number;
  criticalFindingsCount: number;
}

export function RepositoriesMetrics({
  qubesCount,
  completedScansCount,
  totalFindingsCount,
  criticalFindingsCount,
}: RepositoriesMetricsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="p-4 bg-[#0A0D14]/90 border border-white/10 rounded-2xl shadow-xl flex items-center justify-between">
        <div>
          <div className="text-[11px] font-mono text-[#71717A]">Connected Repositories</div>
          <div className="text-2xl font-black font-mono text-white mt-0.5">{qubesCount}</div>
          <div className="text-[10px] text-emerald-400 font-mono mt-0.5">Active Workspace Targets</div>
        </div>
        <div className="p-3 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B]">
          <FolderGit2 className="w-5 h-5" />
        </div>
      </div>

      <div className="p-4 bg-[#0A0D14]/90 border border-white/10 rounded-2xl shadow-xl flex items-center justify-between">
        <div>
          <div className="text-[11px] font-mono text-[#71717A]">Completed Pipelines</div>
          <div className="text-2xl font-black font-mono text-white mt-0.5">{completedScansCount}</div>
          <div className="text-[10px] text-emerald-400 font-mono mt-0.5">Multi-Engine Verified</div>
        </div>
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
          <ShieldCheck className="w-5 h-5" />
        </div>
      </div>

      <div className="p-4 bg-[#0A0D14]/90 border border-white/10 rounded-2xl shadow-xl flex items-center justify-between">
        <div>
          <div className="text-[11px] font-mono text-[#71717A]">Total Findings</div>
          <div className="text-2xl font-black font-mono text-white mt-0.5">{totalFindingsCount}</div>
          <div className="text-[10px] text-amber-400 font-mono mt-0.5">Across Codebases</div>
        </div>
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
          <AlertCircle className="w-5 h-5" />
        </div>
      </div>

      <div className="p-4 bg-[#0A0D14]/90 border border-white/10 rounded-2xl shadow-xl flex items-center justify-between">
        <div>
          <div className="text-[11px] font-mono text-[#71717A]">Critical Findings</div>
          <div className="text-2xl font-black font-mono text-[#FF4D4D] mt-0.5">{criticalFindingsCount}</div>
          <div className="text-[10px] text-rose-400 font-mono mt-0.5">Requires Remediation</div>
        </div>
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400">
          <ShieldAlert className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

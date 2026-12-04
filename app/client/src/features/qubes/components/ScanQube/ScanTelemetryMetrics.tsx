import React from 'react';
import { Activity, Clock, AlertCircle, AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ScanStage, SeverityCounts } from '../../types/scanQube.types';

interface ScanTelemetryMetricsProps {
  currentStage: ScanStage;
  isScanning: boolean;
  elapsedTime: number;
  severityCounts: SeverityCounts;
}

export function ScanTelemetryMetrics({
  currentStage,
  isScanning,
  elapsedTime,
  severityCounts,
}: ScanTelemetryMetricsProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {/* Metric 1: Pipeline State */}
      <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-[#FF2D2D]/30 transition-all shadow-md relative overflow-hidden group">
        <div className="flex items-center justify-between text-zinc-400 mb-1.5">
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
            Pipeline Stage
          </span>
          <Activity className="w-3.5 h-3.5 text-[#FF2D2D]" />
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-sm sm:text-base font-extrabold font-mono text-white truncate uppercase">
            {currentStage.replace(/_/g, ' ')}
          </span>
          {isScanning && (
            <span className="text-[11px] font-mono font-bold text-amber-400 flex items-center">
              <Clock className="w-3 h-3 mr-0.5" /> {elapsedTime}s
            </span>
          )}
        </div>
        <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ${
              currentStage === 'COMPLETED'
                ? 'bg-emerald-500 w-full'
                : currentStage === 'FAILED'
                ? 'bg-red-500 w-full'
                : 'bg-gradient-to-r from-red-600 to-[#FF2D2D] w-[65%] animate-pulse'
            }`}
          />
        </div>
      </div>

      {/* Metric 2: Critical Findings */}
      <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-red-500/30 transition-all shadow-md relative overflow-hidden group">
        <div className="flex items-center justify-between text-zinc-400 mb-1.5">
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
            Critical
          </span>
          <AlertCircle className="w-3.5 h-3.5 text-red-500" />
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-xl font-extrabold font-mono text-red-500">
            {severityCounts.critical}
          </span>
          <span className="text-[10px] font-mono font-bold text-red-400 px-1.5 py-0.5 rounded bg-red-500/10 border border-red-500/20">
            BLOCKER
          </span>
        </div>
        <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-red-500"
            style={{
              width: `${Math.min(100, severityCounts.critical * 25)}%`,
            }}
          />
        </div>
      </div>

      {/* Metric 3: High Severity */}
      <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-amber-500/30 transition-all shadow-md relative overflow-hidden group">
        <div className="flex items-center justify-between text-zinc-400 mb-1.5">
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
            High Severity
          </span>
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-xl font-extrabold font-mono text-amber-400">
            {severityCounts.high}
          </span>
          <span className="text-[10px] font-mono font-bold text-amber-400 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
            RISK
          </span>
        </div>
        <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-amber-500"
            style={{
              width: `${Math.min(100, severityCounts.high * 20)}%`,
            }}
          />
        </div>
      </div>

      {/* Metric 4: Medium & Low */}
      <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-yellow-500/30 transition-all shadow-md relative overflow-hidden group">
        <div className="flex items-center justify-between text-zinc-400 mb-1.5">
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
            Med / Low
          </span>
          <ShieldAlert className="w-3.5 h-3.5 text-yellow-400" />
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-xl font-extrabold font-mono text-yellow-400">
            {severityCounts.medium + severityCounts.low}
          </span>
          <span className="text-[10px] font-mono font-bold text-yellow-400 px-1.5 py-0.5 rounded bg-yellow-500/10 border border-yellow-500/20">
            WARNINGS
          </span>
        </div>
        <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-yellow-500"
            style={{
              width: `${Math.min(100, (severityCounts.medium + severityCounts.low) * 15)}%`,
            }}
          />
        </div>
      </div>

      {/* Metric 5: Total Findings */}
      <div className="p-3.5 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-emerald-500/30 transition-all shadow-md relative overflow-hidden group col-span-2 sm:col-span-1">
        <div className="flex items-center justify-between text-zinc-400 mb-1.5">
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-zinc-400">
            Total Normalized
          </span>
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
        </div>
        <div className="flex items-baseline justify-between">
          <span className="text-xl font-extrabold font-mono text-white">
            {severityCounts.total}
          </span>
          <span
            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
              severityCounts.total === 0
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-red-500/10 text-red-400 border-red-500/20'
            }`}
          >
            {severityCounts.total === 0 ? 'CLEAN' : 'ACTION REQ'}
          </span>
        </div>
        <div className="mt-2 h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${
              severityCounts.total === 0 ? 'bg-emerald-500 w-full' : 'bg-red-500 w-[80%]'
            }`}
          />
        </div>
      </div>
    </div>
  );
}

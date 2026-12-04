import React from 'react';
import { Layers, ShieldCheck, Activity, ShieldAlert } from 'lucide-react';
import type { ScanHistoryMetricsData } from '../types/scanHistory.types';

interface ScanHistoryMetricsProps {
  metrics: ScanHistoryMetricsData;
}

export function ScanHistoryMetrics({ metrics }: ScanHistoryMetricsProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md shadow-lg">
        <div className="flex items-center justify-between text-[#71717A] mb-2 font-mono">
          <span className="text-[10px] font-bold uppercase tracking-wider">Total Scans Executed</span>
          <Layers className="w-4 h-4 text-[#A1A1AA]" />
        </div>
        <div className="text-2xl font-black text-white font-mono">{metrics.totalScans}</div>
        <p className="text-[10px] text-[#52525B] mt-0.5 font-mono">Historical scan executions</p>
      </div>

      <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md shadow-lg">
        <div className="flex items-center justify-between text-[#71717A] mb-2 font-mono">
          <span className="text-[10px] font-bold uppercase tracking-wider">Completed Successfully</span>
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="text-2xl font-black text-emerald-400 font-mono">{metrics.completedCount}</div>
        <p className="text-[10px] text-[#52525B] mt-0.5 font-mono">Logs &amp; artifact reports saved</p>
      </div>

      <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md shadow-lg">
        <div className="flex items-center justify-between text-[#71717A] mb-2 font-mono">
          <span className="text-[10px] font-bold uppercase tracking-wider">Active In Pipeline</span>
          <Activity className="w-4 h-4 text-[#FF3B3B]" />
        </div>
        <div className="text-2xl font-black text-[#FF3B3B] font-mono">{metrics.scanningCount}</div>
        <p className="text-[10px] text-[#52525B] mt-0.5 font-mono">Running live container scanners</p>
      </div>

      <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md shadow-lg">
        <div className="flex items-center justify-between text-[#71717A] mb-2 font-mono">
          <span className="text-[10px] font-bold uppercase tracking-wider">Total Findings Mapped</span>
          <ShieldAlert className="w-4 h-4 text-orange-400" />
        </div>
        <div className="text-2xl font-black text-white font-mono">{metrics.totalFindingsAcrossScans}</div>
        <p className="text-[10px] text-[#52525B] mt-0.5 font-mono">Vulnerabilities across scans</p>
      </div>
    </div>
  );
}

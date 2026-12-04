import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { BarChart3, Server, FolderGit2 } from 'lucide-react';
import { GitHubIcon, GitLabIcon } from './WebhookIcons';
import type { ChartTimeRange } from '../types/webhook.types';

interface WebhookTrafficChartProps {
  chartData: Array<{ time: string; events: number; success: number; failed: number }>;
  chartTimeRange: ChartTimeRange;
  setChartTimeRange: (val: ChartTimeRange) => void;
}

export function WebhookTrafficChart({
  chartData,
  chartTimeRange,
  setChartTimeRange,
}: WebhookTrafficChartProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 p-5 rounded-2xl bg-[#12161D] border border-white/[0.07] shadow-xl flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-extrabold font-mono text-white uppercase tracking-wider flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#FF2D2D]" /> Event Activity Stream
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Real-time volume metrics of processed vs failed payloads
            </p>
          </div>

          <div className="flex items-center gap-1 bg-[#090C12] p-1 rounded-lg border border-white/5 self-start">
            {(['1H', '6H', '24H', '7D'] as ChartTimeRange[]).map((range) => (
              <button
                key={range}
                onClick={() => setChartTimeRange(range)}
                className={`px-2.5 py-1 text-[10px] font-mono font-bold rounded ${
                  chartTimeRange === range
                    ? 'bg-[#E11D2E] text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorEvents" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FF2D2D" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#FF2D2D" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="colorSuccess" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22C55E" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="time" stroke="#64748B" fontSize={10} tickLine={false} />
              <YAxis stroke="#64748B" fontSize={10} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0D1017',
                  borderColor: 'rgba(255,45,45,0.2)',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                }}
              />
              <Area type="monotone" dataKey="events" stroke="#FF2D2D" strokeWidth={2} fillOpacity={1} fill="url(#colorEvents)" />
              <Area type="monotone" dataKey="success" stroke="#22C55E" strokeWidth={1.5} fillOpacity={1} fill="url(#colorSuccess)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center justify-center gap-6 mt-3 pt-3 border-t border-white/[0.05] text-[11px] font-mono">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF2D2D]" /> Total Events
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Successful
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Failed
          </span>
        </div>
      </div>

      <div className="space-y-4">
        <div className="p-4 rounded-2xl bg-[#12161D] border border-white/[0.07] shadow-xl">
          <h3 className="text-xs font-extrabold font-mono text-slate-300 uppercase tracking-wider mb-3 flex items-center gap-2">
            <Server className="w-4 h-4 text-blue-400" /> Provider Health Status
          </h3>
          <div className="space-y-2.5">
            <div className="p-2.5 rounded-xl bg-[#0B0E14] border border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <GitHubIcon className="w-4 h-4 text-white" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-white">GitHub</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">824 events today</span>
                </div>
              </div>
              <div className="text-right font-mono">
                <span className="text-[10px] text-emerald-400 block font-bold">● Connected</span>
                <span className="text-[10px] text-slate-400">172ms response</span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[#0B0E14] border border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <GitLabIcon className="w-4 h-4 text-orange-400" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-white">GitLab</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">460 events today</span>
                </div>
              </div>
              <div className="text-right font-mono">
                <span className="text-[10px] text-emerald-400 block font-bold">● Connected</span>
                <span className="text-[10px] text-slate-400">194ms response</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#12161D] border border-white/[0.07] shadow-xl">
          <h3 className="text-xs font-extrabold font-mono text-slate-300 uppercase tracking-wider mb-2.5 flex items-center gap-2">
            <FolderGit2 className="w-4 h-4 text-[#FF2D2D]" /> Top Active Repositories
          </h3>
          <div className="space-y-2 text-xs font-mono">
            {[
              { name: 'payment-gateway', count: 342, pct: 85 },
              { name: 'e-commerce-api', count: 284, pct: 70 },
              { name: 'jqube-dashboard', count: 192, pct: 48 },
              { name: 'user-management', count: 154, pct: 38 },
            ].map((repo) => (
              <div key={repo.name} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300 truncate">{repo.name}</span>
                  <span className="text-slate-400 font-bold">{repo.count} ev</span>
                </div>
                <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-[#FF2D2D] rounded-full"
                    style={{ width: `${repo.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

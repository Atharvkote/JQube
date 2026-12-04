import React from 'react';
import {
  Webhook,
  Play,
  Pause,
  Filter,
  Download,
  RefreshCw,
  Activity,
  ShieldCheck,
  XCircle,
  Zap,
  Radio,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { GitHubIcon, GitLabIcon } from './WebhookIcons';
import type { FilterState } from '../types/webhook.types';

interface WebhookLogsHeaderProps {
  isLiveSimulating: boolean;
  setIsLiveSimulating: (val: boolean) => void;
  showFilterBar: boolean;
  setShowFilterBar: (val: boolean) => void;
  filters: FilterState;
  handleExport: (format: 'JSON' | 'CSV') => void;
  handleManualRefresh: () => void;
}

export function WebhookLogsHeader({
  isLiveSimulating,
  setIsLiveSimulating,
  showFilterBar,
  setShowFilterBar,
  filters,
  handleExport,
  handleManualRefresh,
}: WebhookLogsHeaderProps) {
  return (
    <div className="space-y-6">
      {/* 2. PAGE HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#0D1017] p-5 rounded-2xl border border-white/[0.07] shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#E11D2E]/20 to-red-900/10 border border-[#E11D2E]/30 text-[#FF2D2D] shadow-[0_0_15px_rgba(225,29,46,0.25)]">
              <Webhook className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-extrabold text-white tracking-tight font-sans">
                  Webhook Event Logs
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  LIVE Connected
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 font-medium">
                Monitor, investigate and analyze incoming GitHub and GitLab webhook events in real time.
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsLiveSimulating(!isLiveSimulating)}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-semibold border transition-all flex items-center gap-2 ${
              isLiveSimulating
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-slate-800/60 text-slate-400 border-slate-700 hover:text-white'
            }`}
          >
            {isLiveSimulating ? <Play className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" /> : <Pause className="w-3.5 h-3.5" />}
            <span>Auto Refresh</span>
            <span className={`w-2 h-2 rounded-full ${isLiveSimulating ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
          </button>

          <button
            onClick={() => setShowFilterBar(!showFilterBar)}
            className={`px-3 py-1.5 rounded-xl text-xs font-mono font-semibold border transition-all flex items-center gap-2 ${
              showFilterBar || filters.provider !== 'all' || filters.eventType !== 'all' || filters.status !== 'all'
                ? 'bg-[#E11D2E]/15 text-[#FF2D2D] border-[#E11D2E]/30'
                : 'bg-[#151922] text-slate-300 border-white/[0.08] hover:border-white/20 hover:text-white'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
          </button>

          <button
            onClick={() => handleExport('JSON')}
            className="px-3 py-1.5 rounded-xl text-xs font-mono font-semibold bg-[#151922] text-slate-300 border border-white/[0.08] hover:border-white/20 hover:text-white transition-all flex items-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button
            onClick={handleManualRefresh}
            className="px-3.5 py-1.5 rounded-xl text-xs font-mono font-semibold bg-[#E11D2E] text-white border border-red-500/50 hover:bg-[#FF2D2D] transition-all shadow-[0_0_15px_rgba(225,29,46,0.3)] flex items-center gap-2 active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 3. TOP SECURITY METRICS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-[#FF2D2D]/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">Events Today</span>
            <Activity className="w-4 h-4 text-[#FF2D2D]" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-white">1,284</span>
            <span className="text-[11px] font-mono font-bold text-emerald-400 flex items-center">
              <TrendingUp className="w-3 h-3 mr-0.5" /> 12.4%
            </span>
          </div>
          <div className="mt-2.5 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-red-600 to-[#FF2D2D] w-[75%]" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-emerald-500/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">Success Rate</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-white">98.7%</span>
            <span className="text-[11px] font-mono font-bold text-emerald-400 flex items-center">
              <TrendingUp className="w-3 h-3 mr-0.5" /> +1.2%
            </span>
          </div>
          <div className="mt-2.5 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 w-[98.7%]" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-red-500/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">Failed Events</span>
            <XCircle className="w-4 h-4 text-red-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-white">17</span>
            <span className="text-[11px] font-mono font-bold text-emerald-400 flex items-center">
              <TrendingDown className="w-3 h-3 mr-0.5" /> 8.4%
            </span>
          </div>
          <div className="mt-2.5 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-red-500 w-[15%]" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-blue-500/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">Avg Response</span>
            <Zap className="w-4 h-4 text-blue-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-white">184 ms</span>
            <span className="text-[11px] font-mono font-bold text-emerald-400 flex items-center">
              <TrendingDown className="w-3 h-3 mr-0.5" /> 14 ms
            </span>
          </div>
          <div className="mt-2.5 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 w-[45%]" />
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 p-4 rounded-xl bg-[#12161D] border border-white/[0.07] hover:border-[#FF2D2D]/30 transition-all shadow-md relative overflow-hidden group">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-slate-400">Active Listeners</span>
            <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-extrabold font-mono text-white">2</span>
            <span className="text-[10px] font-mono text-slate-400">GitHub + GitLab</span>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 bg-emerald-500/10 text-emerald-400 text-[9px] font-mono font-bold rounded">
              Healthy
            </span>
            <span className="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 text-[9px] font-mono font-bold rounded">
              SSL Verified
            </span>
          </div>
        </div>
      </div>

      {/* 4. WEBHOOK LISTENER CARD */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-[#12161D] via-[#151A23] to-[#12161D] border border-[#FF2D2D]/20 shadow-[0_0_25px_rgba(0,0,0,0.4)] relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
              <Radio className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-mono font-extrabold tracking-wider text-emerald-400 uppercase">
                  ● WEBHOOK LISTENER ACTIVE
                </span>
                <span className="px-2 py-0.5 text-[9px] font-mono font-bold bg-emerald-500/10 text-emerald-400 rounded-full border border-emerald-500/20">
                  HEALTHY
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-slate-300">
                <span className="flex items-center gap-1.5">
                  <GitHubIcon className="w-3.5 h-3.5 text-slate-400" />
                  <code className="font-mono text-[11px] text-slate-300 bg-black/40 px-1.5 py-0.5 rounded border border-white/5">
                    /api/webhooks/github
                  </code>
                </span>
                <span className="flex items-center gap-1.5">
                  <GitLabIcon className="w-3.5 h-3.5 text-orange-400" />
                  <code className="font-mono text-[11px] text-slate-300 bg-black/40 px-1.5 py-0.5 rounded border border-white/5">
                    /api/webhooks/gitlab
                  </code>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 border-t lg:border-t-0 border-white/[0.07] pt-3 lg:pt-0">
            <div className="flex items-center gap-4 text-xs font-mono">
              <div>
                <span className="text-[10px] text-slate-400 block uppercase">Last Event</span>
                <span className="font-bold text-white">8 seconds ago</span>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <span className="text-[10px] text-slate-400 block uppercase">Events/sec</span>
                <span className="font-bold text-emerald-400">3.2</span>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <span className="text-[10px] text-slate-400 block uppercase">Response</span>
                <span className="font-bold text-blue-400">184ms</span>
              </div>
            </div>

            <div className="flex items-center gap-1 h-6">
              {[40, 70, 30, 90, 50, 80, 45, 95, 60, 30, 85].map((h, i) => (
                <span
                  key={i}
                  className="w-1 bg-[#FF2D2D] rounded-full animate-pulse"
                  style={{
                    height: `${h}%`,
                    animationDuration: `${0.6 + (i % 5) * 0.2}s`,
                  }}
                />
              ))}
            </div>

            <span className="px-3.5 py-1.5 bg-emerald-500/10 text-emerald-400 font-mono text-xs font-extrabold rounded-xl border border-emerald-500/30 flex items-center gap-2 shadow-[0_0_12px_rgba(34,197,94,0.15)]">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              LISTENING
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

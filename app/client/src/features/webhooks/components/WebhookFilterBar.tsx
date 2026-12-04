import React from 'react';
import { Search, AlertTriangle, Sparkles, XCircle } from 'lucide-react';
import type { FilterState } from '../types/webhook.types';

interface WebhookFilterBarProps {
  filters: FilterState;
  setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  showFilterBar: boolean;
  activeTab: 'all' | 'failed' | 'insights';
  setActiveTab: (tab: 'all' | 'failed' | 'insights') => void;
  filteredCount: number;
  failedCount: number;
  onClearFilters: () => void;
}

export function WebhookFilterBar({
  filters,
  setFilters,
  showFilterBar,
  activeTab,
  setActiveTab,
  filteredCount,
  failedCount,
  onClearFilters,
}: WebhookFilterBarProps) {
  return (
    <div className="p-4 rounded-2xl bg-[#12161D] border border-white/[0.07] shadow-xl space-y-3">
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            id="webhook-search-input"
            type="text"
            placeholder="Search events, repositories, commits..."
            value={filters.search}
            onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            className="w-full pl-9 pr-14 py-2 rounded-xl bg-[#090C12] border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#FF2D2D] focus:ring-1 focus:ring-[#FF2D2D] transition-all font-mono"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono font-bold text-slate-400 bg-white/5 border border-white/10 px-1.5 py-0.5 rounded">
            ⌘K
          </kbd>
        </div>

        <div className="flex items-center gap-1.5 bg-[#090C12] p-1 rounded-xl border border-white/5 w-full md:w-auto">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
              activeTab === 'all' ? 'bg-[#E11D2E] text-white shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            All Events ({filteredCount})
          </button>
          <button
            onClick={() => setActiveTab('failed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'failed' ? 'bg-red-900/60 text-red-200 border border-red-500/40' : 'text-slate-400 hover:text-white'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
            Failed ({failedCount})
          </button>
          <button
            onClick={() => setActiveTab('insights')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'insights' ? 'bg-blue-900/60 text-blue-200 border border-blue-500/40' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-400" />
            Insights
          </button>
        </div>
      </div>

      {(showFilterBar || filters.provider !== 'all' || filters.eventType !== 'all' || filters.status !== 'all') && (
        <div className="pt-3 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Provider</label>
            <select
              value={filters.provider}
              onChange={(e) => setFilters((prev) => ({ ...prev, provider: e.target.value as any }))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#090C12] border border-white/10 text-slate-200 focus:outline-none focus:border-[#FF2D2D]"
            >
              <option value="all">All Providers</option>
              <option value="github">GitHub</option>
              <option value="gitlab">GitLab</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Event Type</label>
            <select
              value={filters.eventType}
              onChange={(e) => setFilters((prev) => ({ ...prev, eventType: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#090C12] border border-white/10 text-slate-200 focus:outline-none focus:border-[#FF2D2D]"
            >
              <option value="all">All Event Types</option>
              <option value="push">Push</option>
              <option value="pull_request">Pull Request</option>
              <option value="merge">Merge</option>
              <option value="release">Release</option>
              <option value="delete">Delete</option>
              <option value="workflow">Workflow</option>
            </select>
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#090C12] border border-white/10 text-slate-200 focus:outline-none focus:border-[#FF2D2D]"
            >
              <option value="all">All Statuses</option>
              <option value="scanned">Scanned</option>
              <option value="scanning">Scanning</option>
              <option value="failed">Failed</option>
              <option value="processing">Processing</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={onClearFilters}
              className="w-full px-3 py-1.5 rounded-lg bg-red-950/40 border border-red-800/40 text-red-300 hover:bg-red-900/60 font-bold transition-all text-center flex items-center justify-center gap-1.5"
            >
              <XCircle className="w-3.5 h-3.5" />
              Clear Filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

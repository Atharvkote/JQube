import React from 'react';
import { Search } from 'lucide-react';

interface ScanHistoryFilterBarProps {
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  selectedQubeId: string;
  onSelectQubeFilter: (qubeId: string) => void;
  qubes: any[];
  statusFilter: string;
  setStatusFilter: (status: string) => void;
  setCurrentPage: (page: number) => void;
}

export function ScanHistoryFilterBar({
  searchTerm,
  setSearchTerm,
  selectedQubeId,
  onSelectQubeFilter,
  qubes,
  statusFilter,
  setStatusFilter,
  setCurrentPage,
}: ScanHistoryFilterBarProps) {
  return (
    <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-3.5 rounded-xl bg-[#12141A]/95 border border-white/[0.08] backdrop-blur-md shadow-xl">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
        {/* Search Input */}
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by job ID, repo, branch..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-[#0D0F14] border border-white/[0.08] text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B]/40 focus:ring-1 focus:ring-[#FF3B3B]/20 font-mono transition-all"
          />
        </div>

        {/* Repository Dropdown Selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono text-[#71717A] shrink-0">Repository:</span>
          <select
            value={selectedQubeId || ''}
            onChange={(e) => onSelectQubeFilter(e.target.value)}
            className="bg-[#0D0F14] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B] cursor-pointer"
          >
            <option value="">All Codebases ({qubes.length})</option>
            {qubes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.qubeName || q.name || q.repoName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Status Filter Buttons */}
      <div className="flex items-center gap-1.5 self-end md:self-auto flex-wrap">
        {['All', 'Completed', 'Scanning', 'Failed'].map((status) => (
          <button
            key={status}
            onClick={() => {
              setStatusFilter(status);
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
              statusFilter === status
                ? 'bg-[#FF3B3B] text-white shadow-md shadow-[#FF3B3B]/25 font-bold'
                : 'bg-[#0D0F14] text-[#71717A] hover:text-white border border-white/[0.06]'
            }`}
          >
            {status}
          </button>
        ))}
      </div>
    </div>
  );
}

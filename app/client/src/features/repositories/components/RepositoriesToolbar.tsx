import React from 'react';
import { Search, LayoutGrid, LayoutList } from 'lucide-react';

interface RepositoriesToolbarProps {
  search: string;
  setSearch: (val: string) => void;
  filteredCount: number;
  totalCount: number;
  viewMode: 'grid' | 'list';
  setViewMode: (mode: 'grid' | 'list') => void;
}

export function RepositoriesToolbar({
  search,
  setSearch,
  filteredCount,
  totalCount,
  viewMode,
  setViewMode,
}: RepositoriesToolbarProps) {
  return (
    <div className="bg-[#0A0D14]/90 border border-white/10 rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="relative flex-1 max-w-xl">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#71717A]" />
        <input
          type="text"
          placeholder="Search repositories by name, language, or URL..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2 bg-[#05070A] border border-white/10 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] font-sans"
        />
      </div>

      <div className="flex items-center gap-3">
        <span className="text-xs font-mono text-[#71717A]">
          Showing {filteredCount} of {totalCount} repositories
        </span>

        <div className="flex items-center gap-1 p-1 bg-[#05070A] border border-white/10 rounded-xl">
          <button
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30'
                : 'text-[#71717A] hover:text-white'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
              viewMode === 'list'
                ? 'bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30'
                : 'text-[#71717A] hover:text-white'
            }`}
            title="List View"
          >
            <LayoutList className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

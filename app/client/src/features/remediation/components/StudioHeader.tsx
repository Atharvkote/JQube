// JQube — Remediation Studio Header Bar (TSX)

import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderGit2,
  GitBranch,
  ShieldAlert,
  Code,
  FileDiff,
  PanelRight,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';

interface StudioHeaderProps {
  qubeName: string;
  targetBranch: string;
  totalFindingsCount: number;
  patchedFilesCount: number;
  viewMode: 'editor' | 'diff';
  setViewMode: (mode: 'editor' | 'diff') => void;
  showCopilot: boolean;
  setShowCopilot: (show: boolean | ((prev: boolean) => boolean)) => void;
  isFullscreen: boolean;
  setIsFullscreen: (full: boolean | ((prev: boolean) => boolean)) => void;
  selectedQubeId: string;
}

export function StudioHeader({
  qubeName,
  targetBranch,
  totalFindingsCount,
  patchedFilesCount,
  viewMode,
  setViewMode,
  showCopilot,
  setShowCopilot,
  isFullscreen,
  setIsFullscreen,
  selectedQubeId,
}: StudioHeaderProps) {
  const navigate = useNavigate();

  return (
    <div className="h-12 border-b border-zinc-800 bg-[#080B12] px-3 sm:px-4 flex items-center justify-between shrink-0 select-none">
      {/* Left: Studio Brand & Active Repo Indicator */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <FolderGit2 className="w-4 h-4 text-zinc-300" />
          <span className="font-bold text-xs tracking-wide text-white hidden sm:inline">
            Remediation Studio
          </span>
          <span className="text-zinc-600 hidden sm:inline">/</span>
        </div>

        {/* Current Active Repo Badge */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate text-xs font-mono font-semibold text-white bg-[#10141F] px-2.5 py-1 rounded-lg border border-zinc-700/80">
            {qubeName}
          </span>

          {/* See Findings Button */}
          <button
            onClick={() => navigate(`/vulnerabilities?qubeId=${selectedQubeId}`)}
            className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#10141F] hover:bg-[#161D2C] border border-zinc-700/80 text-[11px] font-mono text-zinc-300 hover:text-white transition-all cursor-pointer whitespace-nowrap"
            title="Inspect security findings in Findings Explorer"
          >
            <ShieldAlert className="w-3 h-3 text-rose-400" />
            <span>See Findings</span>
          </button>
        </div>

        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#121622] text-zinc-300 border border-zinc-700 shrink-0">
          <GitBranch className="w-2.5 h-2.5 text-zinc-400" />
          <span>{targetBranch || 'main'}</span>
        </span>

        <span className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono text-zinc-400 bg-white/5 border border-zinc-800 shrink-0">
          <span>{totalFindingsCount} findings</span>
        </span>
      </div>

      {/* Center: View Switcher (VS Code Editor vs Diff Review) */}
      <div className="flex items-center gap-1 bg-[#05070B] p-0.5 rounded-lg border border-zinc-800 shrink-0">
        <button
          onClick={() => setViewMode('editor')}
          className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'editor'
            ? 'bg-[#151B28] text-white border border-zinc-700 shadow-sm'
            : 'text-zinc-400 hover:text-white'
            }`}
        >
          <Code className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden sm:inline">Code Editor</span>
          <span className="sm:hidden">Code</span>
        </button>
        <button
          onClick={() => setViewMode('diff')}
          className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${viewMode === 'diff'
            ? 'bg-[#151B28] text-white border border-zinc-700 shadow-sm'
            : 'text-zinc-400 hover:text-white'
            }`}
        >
          <FileDiff className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Diff Review</span>
          <span className="sm:hidden">Diff</span>
          {patchedFilesCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-emerald-500/20 text-emerald-400 font-mono font-bold">
              {patchedFilesCount}
            </span>
          )}
        </button>
      </div>

      {/* Right: R-Agent status + Toggle Copilot + Fullscreen & Exit */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0C101A] border border-zinc-800 text-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[11px] text-zinc-300 font-mono">R-Agent Online</span>
        </div>

        {/* Toggle Copilot Button */}
        <button
          onClick={() => setShowCopilot(!showCopilot)}
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${showCopilot
            ? 'bg-[#151B28] text-white border-zinc-700'
            : 'bg-[#0E121B] text-zinc-400 border-zinc-800 hover:text-white'
            }`}
          title={showCopilot ? 'Hide R-Agent Copilot' : 'Show R-Agent Copilot'}
        >
          <PanelRight className="w-4 h-4" />
        </button>

        {/* Fullscreen Button */}
        <button
          onClick={() => setIsFullscreen(!isFullscreen)}
          className="p-1.5 rounded-lg bg-[#0E121B] hover:bg-[#161D2C] border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          onClick={() => navigate('/remediation')}
          className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#10141F] hover:bg-[#161D2C] border border-zinc-700/80 text-xs font-semibold text-zinc-300 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer"
          title="Exit studio and return to repository list"
        >
          <X className="w-3.5 h-3.5 text-zinc-400" />
          <span className="hidden sm:inline">Exit Studio</span>
        </button>
      </div>
    </div>
  );
}

export default StudioHeader;


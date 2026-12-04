import React from 'react';
import { Link } from 'react-router-dom';
import {
  Workflow,
  Plus,
  Play,
  RotateCw,
  GitBranch,
  GitCommit,
  Sun,
  CloudSun,
  CloudRain,
  Shield,
  ShieldCheck,
  ShieldAlert,
  ChevronRight,
  ExternalLink,
  Layers,
  Terminal,
  Activity,
  Box,
} from 'lucide-react';
import StatusIndicator from '@/shared/components/data-display/status-indicator';
import { toast } from 'sonner';
import { StageStatus } from '../types/pipeline.types';

export interface ConfiguredPipelineDisplay {
  id: string;
  qubeId: string;
  name: string;
  repositoryFullName: string;
  branch: string;
  buildTool: string;
  stagesCount: number;
  isActive: boolean;
  totalRuns: number;
  latestRun?: {
    id: string;
    runNumber?: number;
    status: StageStatus;
    commit: string;
    duration: string;
    timeAgo: string;
    weather?: string;
    evidenceGatePassed?: boolean;
    criticalFindings?: number;
    totalFindings?: number;
  } | null;
}

interface PipelineCatalogTableProps {
  pipelines: ConfiguredPipelineDisplay[];
  catalogFilter: 'all' | 'active' | 'with-runs';
  setCatalogFilter: (filter: 'all' | 'active' | 'with-runs') => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  rowDensity: 'S' | 'M' | 'L';
  setRowDensity: (density: 'S' | 'M' | 'L') => void;
  handleOpenPipelineRuns: (pipelineId: string) => void;
  handleTriggerPipeline: (pipelineId: string, pipelineName: string) => void;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  navigate: (path: string) => void;
}

export const PipelineCatalogTable: React.FC<PipelineCatalogTableProps> = ({
  pipelines,
  catalogFilter,
  setCatalogFilter,
  searchQuery,
  setSearchQuery,
  rowDensity,
  setRowDensity,
  handleOpenPipelineRuns,
  handleTriggerPipeline,
  isRefreshing,
  onRefresh,
  navigate,
}) => {
  // Filter pipelines based on filter tab and search
  const filteredPipelines = pipelines.filter((p) => {
    if (catalogFilter === 'active' && !p.isActive) return false;
    if (catalogFilter === 'with-runs' && p.totalRuns === 0) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = (p.name || '').toLowerCase().includes(q);
      const matchRepo = (p.repositoryFullName || '').toLowerCase().includes(q);
      const matchBranch = (p.branch || '').toLowerCase().includes(q);
      const matchTool = (p.buildTool || '').toLowerCase().includes(q);
      return matchName || matchRepo || matchBranch || matchTool;
    }
    return true;
  });

  const handleItemClick = (item: ConfiguredPipelineDisplay) => {
    if (item.totalRuns === 0) {
      toast.info('No pipeline runs yet', {
        description: 'Trigger a new run to execute builds and security testing.',
      });
    }
    handleOpenPipelineRuns(item.id);
  };

  return (
    <div className="space-y-4">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#05070D]/95 border border-[#FF3B3B]/25 rounded-xl p-5 sm:p-6 text-white shadow-2xl relative overflow-hidden backdrop-blur-2xl">
        <div className="absolute top-0 right-0 w-80 h-36 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none -z-10" />
        <div>
          <div className="flex items-center gap-2.5">
            <Workflow className="w-6 h-6 text-[#FF3B3B]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans">
              Recent Runs &amp; Pipelines
            </h1>
          </div>
          <p className="text-xs text-zinc-400 font-sans mt-1">
            Enterprise DevSecOps multi-pipeline orchestration, stability health metrics, and execution triggers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="px-3.5 py-2 bg-[#121620] hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 rounded-lg text-xs font-sans font-semibold flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              title="Refresh pipelines"
            >
              <RotateCw className={`w-3.5 h-3.5 text-[#FF3B3B] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          <Link
            to="/pipelines/create"
            className="px-4 py-2 bg-gradient-to-r from-[#FF3B3B] to-[#D92B2B] hover:brightness-110 text-white font-sans font-semibold text-xs rounded-lg shadow-lg shadow-[#FF3B3B]/20 flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Create Pipeline</span>
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#0A0D14] border border-white/10 rounded-lg px-4 py-2.5 shadow-md">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCatalogFilter('all')}
            className={`px-3 py-1 rounded-md text-xs font-sans font-semibold transition-all cursor-pointer ${catalogFilter === 'all'
                ? 'bg-[#FF3B3B]/15 text-[#FF4D4D] border border-[#FF3B3B]/35 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
              }`}
          >
            All ({pipelines.length})
          </button>
          <button
            onClick={() => setCatalogFilter('active')}
            className={`px-3 py-1 rounded-md text-xs font-sans font-semibold transition-all cursor-pointer ${catalogFilter === 'active'
                ? 'bg-[#FF3B3B]/15 text-[#FF4D4D] border border-[#FF3B3B]/35 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
              }`}
          >
            Active
          </button>
          <button
            onClick={() => setCatalogFilter('with-runs')}
            className={`px-3 py-1 rounded-md text-xs font-sans font-semibold transition-all cursor-pointer ${catalogFilter === 'with-runs'
                ? 'bg-[#FF3B3B]/15 text-[#FF4D4D] border border-[#FF3B3B]/35 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
              }`}
          >
            With Runs
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search pipelines, repos, branches..."
            className="w-full sm:w-64 bg-[#07090F] border border-white/10 focus:border-[#FF3B3B]/50 rounded-lg px-3 py-1 text-xs text-white placeholder-zinc-500 font-sans focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white text-xs cursor-pointer"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Pipelines Table */}
      <div className="border border-white/10 hover:border-[#FF3B3B]/30 transition-colors rounded-xl overflow-hidden bg-[#0A0D14] shadow-2xl">
        <div className="overflow-x-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-[#07090F] text-[11px] font-sans font-bold uppercase tracking-wider text-zinc-400">
                <th className="py-3.5 px-4 w-14 text-center">Status</th>
                <th className="py-3.5 px-4 w-14 text-center">Health</th>
                <th className="py-3.5 px-6">Pipeline &amp; Target Repository ↓</th>
                <th className="py-3.5 px-6">Branch &amp; Engine</th>
                <th className="py-3.5 px-6">Stages</th>
                <th className="py-3.5 px-6">Latest Execution</th>
                <th className="py-3.5 px-6 text-center">Total Runs</th>
                <th className="py-3.5 px-6 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-sans text-xs">
              {filteredPipelines.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-zinc-400">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <Workflow className="w-8 h-8 text-zinc-600 animate-pulse" />
                      <p className="text-sm font-medium text-zinc-300">No DevSecOps pipelines discovered</p>
                      <p className="text-xs text-zinc-500 max-w-sm">
                        Create a pipeline for your connected repositories to configure automated build, security scanners, and Evidence Gate validation.
                      </p>
                      <div className="flex items-center gap-2.5 mt-2">
                        <Link
                          to="/pipelines/create"
                          className="px-4 py-2 bg-[#FF3B3B] hover:bg-[#FF4D4D] text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-lg shadow-[#FF3B3B]/20 flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Pipeline</span>
                        </Link>
                        <button
                          onClick={() => navigate('/repositories')}
                          className="px-4 py-2 bg-[#121620] hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/10 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                        >
                          Browse Qubes
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPipelines.map((item) => {
                  const pyClass = rowDensity === 'S' ? 'py-2.5' : rowDensity === 'L' ? 'py-4.5' : 'py-3.5';
                  const latest = item.latestRun;
                  const latestStatus = latest?.status || 'QUEUED';
                  const isSuccess = latestStatus === 'SUCCESS';
                  const isFailed = latestStatus === 'FAILED';
                  const isRunning = latestStatus === 'RUNNING';

                  return (
                    <tr
                      key={item.id}
                      onClick={() => handleItemClick(item)}
                      className="hover:bg-[#121622]/80 cursor-pointer transition-colors group"
                    >
                      {/* Column Status */}
                      <td className={`${pyClass} px-4 text-center`}>
                        <div className="flex justify-center">
                          <StatusIndicator
                            status={item.isActive ? (latest ? latestStatus : 'SUCCESS') : 'PENDING'}
                            label={item.isActive ? (latest ? latestStatus : 'Active') : 'Disabled'}
                            size="sm"
                          />
                        </div>
                      </td>

                      {/* Column Weather */}
                      <td className={`${pyClass} px-4 text-center`}>
                        <div className="flex justify-center">
                          {isFailed ? (
                            <span title="Unstable: recent execution failure">
                              <CloudRain className="w-4 h-4 text-[#FF4D4D]" />
                            </span>
                          ) : isRunning ? (
                            <span title="In progress: execution running">
                              <CloudSun className="w-4 h-4 text-amber-400" />
                            </span>
                          ) : (
                            <span title="Stable: zero critical regressions">
                              <Sun className="w-4 h-4 text-emerald-400 fill-emerald-400/20" />
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Column Pipeline & Repository Target */}
                      <td className={`${pyClass} px-6`}>
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-xl bg-[#14080A] border border-[#FF3B3B]/25 text-[#FF3B3B] group-hover:border-[#FF3B3B]/60 transition-colors shrink-0">
                            <Workflow className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-white font-bold text-sm font-sans group-hover:text-[#FF3B3B] transition-colors truncate block">
                                {item.name}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-zinc-400 truncate block mt-0.5">
                              {item.repositoryFullName}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Column Branch & Engine */}
                      <td className={`${pyClass} px-6`}>
                        <div className="flex flex-col gap-1 text-xs font-mono">
                          <span className="inline-flex items-center gap-1 text-zinc-300">
                            <GitBranch className="w-3 h-3 text-[#FF3B3B]" />
                            <span>{item.branch || 'main'}</span>
                          </span>
                          <span className="text-[10px] text-zinc-400 uppercase font-semibold">
                            {item.buildTool || '.'}
                          </span>
                        </div>
                      </td>

                      {/* Column Stages */}
                      <td className={`${pyClass} px-6`}>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono text-zinc-300 bg-white/5 border border-white/10">
                          <Layers className="w-3 h-3 text-[#FF3B3B]" />
                          <span>{item.stagesCount} Stages</span>
                        </span>
                      </td>

                      {/* Column Latest Execution */}
                      <td className={`${pyClass} px-6`}>
                        {latest ? (
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded ${isSuccess
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                    : isFailed
                                      ? 'bg-[#FF3B3B]/15 text-[#FF4D4D] border border-[#FF3B3B]/20'
                                      : 'bg-amber-500/15 text-amber-400 border border-amber-500/20'
                                  }`}
                              >
                                {latest.status}
                              </span>
                              <span className="text-xs font-mono text-zinc-400">
                                {latest.duration}
                              </span>
                            </div>
                            <span className="text-[10px] text-zinc-500 font-sans">
                              {latest.timeAgo}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-500 italic">No runs executed</span>
                        )}
                      </td>

                      {/* Column Total Runs */}
                      <td className={`${pyClass} px-6 text-center`}>
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#14080A] text-[#FF4D4D] border border-[#FF3B3B]/25">
                          {item.totalRuns} {item.totalRuns === 1 ? 'Run' : 'Runs'}
                        </span>
                      </td>

                      {/* Column Actions */}
                      <td className={`${pyClass} px-6 text-center`}>
                        <div
                          className="flex items-center justify-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => handleTriggerPipeline(item.id, item.name)}
                            className="p-1.5 rounded-lg bg-[#14080A] hover:bg-[#200A0D] text-zinc-300 hover:text-white border border-[#FF3B3B]/25 hover:border-[#FF3B3B] transition-all cursor-pointer"
                            title="Trigger immediate execution"
                          >
                            <Play className="w-3.5 h-3.5 text-[#FF3B3B] fill-current" />
                          </button>

                          <button
                            onClick={() => handleItemClick(item)}
                            className="px-3 py-1.5 rounded-lg bg-[#121620] hover:bg-[#1A2030] text-zinc-200 hover:text-white border border-white/10 hover:border-[#FF3B3B]/40 text-xs font-sans font-semibold flex items-center gap-1 transition-all cursor-pointer"
                          >
                            <span>View Runs</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#FF3B3B]" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

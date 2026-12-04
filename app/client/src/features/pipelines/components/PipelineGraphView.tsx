import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Workflow,
  RotateCw,
  Check,
  X,
  ShieldAlert,
  GitBranch,
  GitCommit,
  Clock,
  ArrowLeft,
  Bot,
  Lock,
} from 'lucide-react';
import StatusIndicator from '@/shared/components/data-display/status-indicator';
import { PipelineStageDef, StageStatus } from '../types/pipeline.types';
import { getRailColor } from '../utils/pipelineStageMapper';

interface PipelineGraphViewProps {
  activeScan: any;
  scanFindings: any[];
  overallSuccess: boolean;
  overallFailed: boolean;
  activeTab: 'pipeline' | 'changes' | 'tests' | 'artifacts';
  setActiveTab: (tab: 'pipeline' | 'changes' | 'tests' | 'artifacts') => void;
  selectedScanId: string;
  setSelectedScanId: (id: string) => void;
  scans: any[];
  pipelineStages: PipelineStageDef[];
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  handleOpenPreflightModal: (qubeId?: string, qubeName?: string, branch?: string) => void;
  setViewMode: (mode: 'runs' | 'graph') => void;
  navigate: (path: string) => void;
}

export const PipelineGraphView: React.FC<PipelineGraphViewProps> = ({
  activeScan,
  scanFindings,
  overallSuccess,
  overallFailed,
  activeTab,
  setActiveTab,
  selectedScanId,
  setSelectedScanId,
  scans,
  pipelineStages,
  selectedNodeId,
  setSelectedNodeId,
  handleOpenPreflightModal,
  setViewMode,
  navigate,
}) => {
  const renderStageBox = (
    id: string,
    stageNumber: string,
    headline: string,
    _subtitle: string,
    status: StageStatus,
    _duration: string,
    _meta: string,
    Icon: React.ElementType,
    leftPx: number,
    topPx: number,
    accentMode?: 'red' | 'default'
  ) => {
    const isSelected = selectedNodeId === id;
    const isPassed = status === 'SUCCESS';
    const isRunning = status === 'RUNNING';
    const isFailed = status === 'FAILED';

    return (
      <div
        key={id}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedNodeId(id);
        }}
        style={{ left: `${leftPx}px`, top: `${topPx}px` }}
        className={`absolute w-[184px] h-[44px] rounded-xl border px-3 py-2 flex items-center justify-between cursor-pointer transition-all duration-200 select-none z-10 group/stage ${isSelected
          ? 'bg-gradient-to-r from-[#22090C] to-[#140507] border-[#FF3B3B] ring-2 ring-[#FF3B3B]/60 shadow-[0_0_20px_rgba(255,59,59,0.35)]'
          : isFailed
            ? 'bg-gradient-to-r from-[#18080A] to-[#0F0406] border-rose-500/60 hover:border-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.2)]'
            : isRunning
              ? 'bg-gradient-to-r from-[#1A1407] to-[#100C04] border-amber-500/80 ring-1 ring-amber-400/50 shadow-[0_0_16px_rgba(245,158,11,0.25)]'
              : accentMode === 'red'
                ? 'bg-gradient-to-r from-[#1C0A0D] to-[#0F0608] border-[#FF3B3B]/50 hover:border-[#FF3B3B] ring-1 ring-[#FF3B3B]/30 shadow-[0_0_14px_rgba(255,59,59,0.2)]'
                : isPassed
                  ? 'bg-gradient-to-r from-[#090D15] to-[#06080E] border-white/10 hover:border-[#FF3B3B]/50 hover:shadow-[0_0_14px_rgba(255,59,59,0.2)]'
                  : 'bg-[#05060A]/90 border-white/5 hover:border-white/20 opacity-70 hover:opacity-100'
          }`}
        title={`${stageNumber}: ${headline} (${status}) — Click to inspect telemetry & logs`}
      >
        {/* Left: Icon + Stage Number & Name Only */}
        <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
          <Icon
            className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover/stage:scale-110 ${isFailed
              ? 'text-rose-400'
              : isRunning
                ? 'text-amber-400'
                : isPassed
                  ? 'text-emerald-400'
                  : 'text-zinc-500'
              }`}
          />
          <div className="flex items-baseline gap-1.5 min-w-0 truncate">
            {/* <span className="text-[10px] font-mono font-bold uppercase text-[#FF3B3B] shrink-0">
              {stageNumber.split(' ')[0]}
            </span> */}
            <span className="text-xs font-sans font-bold text-zinc-100 truncate tracking-tight group-hover/stage:text-white transition-colors">
              {headline}
            </span>
          </div>
        </div>

        {/* Right: Status Indicator */}
        <div className="shrink-0">
          <StatusIndicator
            status={isPassed ? 'SUCCESS' : isFailed ? 'FAILED' : isRunning ? 'RUNNING' : 'QUEUED'}
            label={isPassed ? 'Success' : isFailed ? 'Failed' : isRunning ? 'Running' : 'Queued'}
            size="xs"
            placement={topPx <= 40 ? 'bottom' : 'top'}
          />
        </div>
      </div>
    );
  };

  const sBuild = pipelineStages[0]?.status || 'PENDING';
  const sSemgrep = pipelineStages[1]?.parallelBranches?.[0]?.status || 'PENDING';
  const sGitleaks = pipelineStages[1]?.parallelBranches?.[1]?.status || 'PENDING';
  const sTrivy = pipelineStages[1]?.parallelBranches?.[2]?.status || 'PENDING';
  const sIac = pipelineStages[1]?.parallelBranches?.[3]?.status || 'PENDING';
  const sCorrelation = pipelineStages[2]?.status || 'PENDING';
  const sRagent = pipelineStages[3]?.status || 'PENDING';
  const sEgSyntax = pipelineStages[4]?.parallelBranches?.[0]?.status || 'PENDING';
  const sEgBuild = pipelineStages[4]?.parallelBranches?.[1]?.status || 'PENDING';
  const sEgTest = pipelineStages[4]?.parallelBranches?.[2]?.status || 'PENDING';
  const sEgRescan = pipelineStages[4]?.parallelBranches?.[3]?.status || 'PENDING';
  const sDeploy = pipelineStages[5]?.status || 'PENDING';

  return (
    <div className="space-y-6">
      {/* 1. Top Banner */}
      <div className="bg-[#05070D]/95 border border-[#FF3B3B]/25 rounded-xl p-5 sm:p-6 text-white shadow-2xl transition-all relative overflow-hidden backdrop-blur-2xl">
        <div className="absolute top-0 right-0 w-80 h-36 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none -z-10" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Status Icon + Pipeline Identity */}
          <div className="flex items-start sm:items-center gap-4">
            <div
              className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 shadow-lg ${overallFailed
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                : overallSuccess
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-400 animate-pulse'
                }`}
            >
              {overallFailed ? (
                <X className="w-6 h-6 stroke-[2.5]" />
              ) : overallSuccess ? (
                <Check className="w-6 h-6 stroke-[2.5]" />
              ) : (
                <RotateCw className="w-6 h-6 animate-spin stroke-[2.5]" />
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    setViewMode('runs');
                    navigate('/pipelines');
                  }}
                  className="px-2.5 py-1 bg-[#121620] hover:bg-zinc-800 text-zinc-300 border border-zinc-700/80 rounded-md text-xs font-sans font-medium flex items-center gap-1.5 cursor-pointer transition-all mr-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>All Runs</span>
                </button>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans">
                  {activeScan?.qubeName || 'ai-based-contactless-ordering'}{' '}
                  <span className="text-zinc-500 font-normal">/</span> pipeline{' '}
                  <span className="font-mono text-zinc-300 font-normal">
                    #{activeScan?.jobId?.substring(0, 8) || 'd6df174d'}
                  </span>
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border ${activeScan?.status === 'COMPLETED'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : activeScan?.status === 'FAILED'
                      ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                      : 'bg-amber-500/15 text-amber-400 border-amber-500/30 animate-pulse'
                    }`}
                >
                  {activeScan?.status || 'QUEUED'}
                </span>

                {scanFindings.length > 0 && (
                  <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#FF3B3B]/15 text-[#FF3B3B] border border-[#FF3B3B]/30 shadow-[0_0_12px_rgba(255,59,59,0.25)]">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#FF3B3B]" />
                    <span>{scanFindings.length} findings detected</span>
                  </span>
                )}
              </div>

              {/* Meta Row */}
              <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs font-sans text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-zinc-500" />
                  <span>
                    Branch: <strong className="font-mono text-zinc-200 font-semibold">{activeScan?.branch || 'master'}</strong>
                  </span>
                </span>
                <span className="text-zinc-700">•</span>
                <span className="flex items-center gap-1.5">
                  <GitCommit className="w-3.5 h-3.5 text-zinc-500" />
                  <span>
                    Commit: <strong className="font-mono text-zinc-200 font-semibold">{activeScan?.commitSha ? activeScan.commitSha.substring(0, 7) : '0000000'}</strong>
                  </span>
                </span>
                <span className="text-zinc-700">•</span>
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-zinc-500" />
                  <span>
                    Duration: <strong className="font-mono text-zinc-200 font-semibold">1m 48s</strong>
                  </span>
                </span>
                <span className="text-zinc-700">•</span>
                <span>4 days ago</span>
              </div>
            </div>
          </div>

          {/* Quick Action Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => handleOpenPreflightModal(activeScan?.qubeId, activeScan?.qubeName, activeScan?.branch)}
              className="px-3.5 py-2 bg-[#161B22] hover:bg-[#202736] text-zinc-200 hover:text-white border border-zinc-700/80 hover:border-[#FF3B3B]/40 rounded-lg text-xs font-sans font-semibold transition-all flex items-center gap-2 shadow-md cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5 text-zinc-400" />
              <span>Re-run</span>
            </button>

            <Link
              to="/remediation/campaigns"
              className="px-3.5 py-2 bg-[#161B22] hover:bg-[#202736] text-zinc-200 hover:text-white border border-zinc-700/80 hover:border-[#FF3B3B]/40 rounded-lg text-xs font-sans font-semibold transition-all flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5 text-[#FF3B3B]" />
              <span>Remediation Studio</span>
            </Link>

            <Link
              to="/evidence-gate"
              className="px-3.5 py-2 bg-[#161B22] hover:bg-[#202736] text-zinc-200 hover:text-white border border-zinc-700/80 hover:border-emerald-500/40 rounded-lg text-xs font-sans font-semibold transition-all flex items-center gap-2 shadow-md cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Evidence Gate</span>
            </Link>
          </div>
        </div>

        {/* Sub-Tabs Bar */}
        <div className="flex items-center gap-1 mt-6 -mb-6 -mx-6 px-6 bg-[#07090E]/60 border-t border-zinc-800/80 overflow-x-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {[
            { id: 'pipeline', label: 'Pipeline' },
            { id: 'changes', label: `Changes (${scanFindings.length} findings)` },
            { id: 'tests', label: 'Security Tests' },
            { id: 'artifacts', label: 'Artifacts' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-5 py-3 text-xs font-sans font-semibold tracking-wide transition-colors relative cursor-pointer ${isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <motion.div
                    layoutId="blueOceanActiveTab"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#FF3B3B] shadow-[0_0_10px_#FF3B3B]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Stage Boxes & Rails */}
      {activeTab === 'pipeline' && (
        <div className="bg-[#080B13] border border-white/10 rounded-xl p-5 sm:p-6 shadow-2xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div>
              <h2 className="text-sm font-bold font-sans tracking-wide uppercase text-zinc-200 flex items-center gap-2">
                <Workflow className="w-4 h-4 text-[#FF3B3B]" />
                <span>Orchestrated Stage Graph &amp; Parallel Execution Flow</span>
              </h2>
              <p className="text-xs text-zinc-400 font-sans mt-0.5">
                Every stage is represented as an interactive box with headline, status, and telemetry data. Click any box to inspect steps.
              </p>
            </div>

            {/* Run Switcher Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-sans text-zinc-400">Select Run:</span>
              <select
                value={selectedScanId}
                onChange={(e) => setSelectedScanId(e.target.value)}
                className="bg-[#121622] hover:bg-[#181F2E] border border-white/15 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-[#FF3B3B] transition-colors cursor-pointer"
              >
                {scans.map((s) => (
                  <option key={s.id || s.jobId} value={s.jobId || s.id}>
                    #{s.jobId?.substring(0, 8) || s.id?.substring(0, 8)} — {s.qubeName || 'Qube'} ({s.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="w-full overflow-x-auto pb-6 pt-4 scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <div
              className="relative min-w-[1440px] h-[370px] bg-[#02050B] rounded-2xl border border-white/10 p-5 shadow-2xl overflow-hidden"
              style={{
                backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            >
              {/* Connecting Rail Tracks */}
              <svg className="absolute inset-0 pointer-events-none" width="1440" height="370">
                {/* Col 1 -> Col 2 */}
                <path d="M 208 86 L 264 86" stroke={getRailColor(sBuild, sSemgrep)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 208 86 C 236 86, 236 144, 264 144" stroke={getRailColor(sBuild, sGitleaks)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 208 86 C 236 86, 236 202, 264 202" stroke={getRailColor(sBuild, sTrivy)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 208 86 C 236 86, 236 260, 264 260" stroke={getRailColor(sBuild, sIac)} strokeWidth="1.5" fill="none" strokeLinecap="round" />

                {/* Col 2 -> Col 3 */}
                <path d="M 448 86 L 504 86" stroke={getRailColor(sSemgrep, sCorrelation)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 448 144 C 476 144, 476 86, 504 86" stroke={getRailColor(sGitleaks, sCorrelation)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 448 202 C 476 202, 476 86, 504 86" stroke={getRailColor(sTrivy, sCorrelation)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 448 260 C 476 260, 476 86, 504 86" stroke={getRailColor(sIac, sCorrelation)} strokeWidth="1.5" fill="none" strokeLinecap="round" />

                {/* Col 3 -> Col 4 */}
                <path d="M 688 86 L 744 86" stroke={getRailColor(sCorrelation, sRagent)} strokeWidth="1.5" fill="none" strokeLinecap="round" />

                {/* Col 4 -> Col 5 */}
                <path d="M 928 86 L 984 86" stroke={getRailColor(sRagent, sEgSyntax)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 928 86 C 956 86, 956 144, 984 144" stroke={getRailColor(sRagent, sEgBuild)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 928 86 C 956 86, 956 202, 984 202" stroke={getRailColor(sRagent, sEgTest)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 928 86 C 956 86, 956 260, 984 260" stroke={getRailColor(sRagent, sEgRescan)} strokeWidth="1.5" fill="none" strokeLinecap="round" />

                {/* Col 5 -> Col 6 */}
                <path d="M 1168 86 L 1224 86" stroke={getRailColor(sEgSyntax, sDeploy)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 1168 144 C 1196 144, 1196 86, 1224 86" stroke={getRailColor(sEgBuild, sDeploy)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 1168 202 C 1196 202, 1196 86, 1224 86" stroke={getRailColor(sEgTest, sDeploy)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
                <path d="M 1168 260 C 1196 260, 1196 86, 1224 86" stroke={getRailColor(sEgRescan, sDeploy)} strokeWidth="1.5" fill="none" strokeLinecap="round" />
              </svg>

              {/* Col 1: Build & Runtime */}
              {pipelineStages[0] &&
                renderStageBox(
                  pipelineStages[0].id,
                  pipelineStages[0].stageNumber,
                  pipelineStages[0].name,
                  pipelineStages[0].subname,
                  pipelineStages[0].status,
                  pipelineStages[0].duration,
                  pipelineStages[0].meta,
                  pipelineStages[0].icon,
                  24,
                  64
                )}

              {/* Col 2: Parallel Scanners */}
              {pipelineStages[1]?.parallelBranches?.[0] &&
                renderStageBox(
                  pipelineStages[1].parallelBranches[0].id,
                  '02.1 SAST',
                  pipelineStages[1].parallelBranches[0].name,
                  pipelineStages[1].parallelBranches[0].subname,
                  pipelineStages[1].parallelBranches[0].status,
                  pipelineStages[1].parallelBranches[0].duration,
                  pipelineStages[1].parallelBranches[0].meta,
                  pipelineStages[1].parallelBranches[0].icon,
                  264,
                  64
                )}
              {pipelineStages[1]?.parallelBranches?.[1] &&
                renderStageBox(
                  pipelineStages[1].parallelBranches[1].id,
                  '02.2 SECRETS',
                  pipelineStages[1].parallelBranches[1].name,
                  pipelineStages[1].parallelBranches[1].subname,
                  pipelineStages[1].parallelBranches[1].status,
                  pipelineStages[1].parallelBranches[1].duration,
                  pipelineStages[1].parallelBranches[1].meta,
                  pipelineStages[1].parallelBranches[1].icon,
                  264,
                  122
                )}
              {pipelineStages[1]?.parallelBranches?.[2] &&
                renderStageBox(
                  pipelineStages[1].parallelBranches[2].id,
                  '',
                  pipelineStages[1].parallelBranches[2].name,
                  pipelineStages[1].parallelBranches[2].subname,
                  pipelineStages[1].parallelBranches[2].status,
                  pipelineStages[1].parallelBranches[2].duration,
                  pipelineStages[1].parallelBranches[2].meta,
                  pipelineStages[1].parallelBranches[2].icon,
                  264,
                  180
                )}
              {pipelineStages[1]?.parallelBranches?.[3] &&
                renderStageBox(
                  pipelineStages[1].parallelBranches[3].id,
                  '02.4 IAC',
                  pipelineStages[1].parallelBranches[3].name,
                  pipelineStages[1].parallelBranches[3].subname,
                  pipelineStages[1].parallelBranches[3].status,
                  pipelineStages[1].parallelBranches[3].duration,
                  pipelineStages[1].parallelBranches[3].meta,
                  pipelineStages[1].parallelBranches[3].icon,
                  264,
                  238
                )}

              {/* Col 3: SARIF Normalization */}
              {pipelineStages[2] &&
                renderStageBox(
                  pipelineStages[2].id,
                  pipelineStages[2].stageNumber,
                  pipelineStages[2].name,
                  pipelineStages[2].subname,
                  pipelineStages[2].status,
                  pipelineStages[2].duration,
                  pipelineStages[2].meta,
                  pipelineStages[2].icon,
                  504,
                  64
                )}

              {/* Col 4: R-Agent Autonomous AI */}
              {pipelineStages[3] &&
                renderStageBox(
                  pipelineStages[3].id,
                  pipelineStages[3].stageNumber,
                  pipelineStages[3].name,
                  pipelineStages[3].subname,
                  pipelineStages[3].status,
                  pipelineStages[3].duration,
                  pipelineStages[3].meta,
                  pipelineStages[3].icon,
                  744,
                  64
                )}

              {/* Col 5: Parallel Evidence Gate */}
              {pipelineStages[4]?.parallelBranches?.[0] &&
                renderStageBox(
                  pipelineStages[4].parallelBranches[0].id,
                  '05.1 SYNTAX',
                  pipelineStages[4].parallelBranches[0].name,
                  pipelineStages[4].parallelBranches[0].subname,
                  pipelineStages[4].parallelBranches[0].status,
                  pipelineStages[4].parallelBranches[0].duration,
                  pipelineStages[4].parallelBranches[0].meta,
                  pipelineStages[4].parallelBranches[0].icon,
                  984,
                  64
                )}
              {pipelineStages[4]?.parallelBranches?.[1] &&
                renderStageBox(
                  pipelineStages[4].parallelBranches[1].id,
                  '05.2 BUILD',
                  pipelineStages[4].parallelBranches[1].name,
                  pipelineStages[4].parallelBranches[1].subname,
                  pipelineStages[4].parallelBranches[1].status,
                  pipelineStages[4].parallelBranches[1].duration,
                  pipelineStages[4].parallelBranches[1].meta,
                  pipelineStages[4].parallelBranches[1].icon,
                  984,
                  122
                )}
              {pipelineStages[4]?.parallelBranches?.[2] &&
                renderStageBox(
                  pipelineStages[4].parallelBranches[2].id,
                  '05.3 TEST',
                  pipelineStages[4].parallelBranches[2].name,
                  pipelineStages[4].parallelBranches[2].subname,
                  pipelineStages[4].parallelBranches[2].status,
                  pipelineStages[4].parallelBranches[2].duration,
                  pipelineStages[4].parallelBranches[2].meta,
                  pipelineStages[4].parallelBranches[2].icon,
                  984,
                  180
                )}
              {pipelineStages[4]?.parallelBranches?.[3] &&
                renderStageBox(
                  pipelineStages[4].parallelBranches[3].id,
                  '05.4 RESCAN',
                  pipelineStages[4].parallelBranches[3].name,
                  pipelineStages[4].parallelBranches[3].subname,
                  pipelineStages[4].parallelBranches[3].status,
                  pipelineStages[4].parallelBranches[3].duration,
                  pipelineStages[4].parallelBranches[3].meta,
                  pipelineStages[4].parallelBranches[3].icon,
                  984,
                  238
                )}

              {/* Col 6: Deploy / PR Delivery */}
              {pipelineStages[5] &&
                renderStageBox(
                  pipelineStages[5].id,
                  pipelineStages[5].stageNumber,
                  pipelineStages[5].name,
                  pipelineStages[5].subname,
                  pipelineStages[5].status,
                  pipelineStages[5].duration,
                  pipelineStages[5].meta,
                  pipelineStages[5].icon,
                  1224,
                  64
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

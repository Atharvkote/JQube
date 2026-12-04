// JQube — Pipeline Execution Dashboard (TSX)
// Real-time stage execution viewer, terminal logs, and Evidence Gate status

import React, { useState } from 'react';
import {
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  Terminal,
  ShieldCheck,
  ShieldAlert,
  GitCommit,
  GitBranch,
  RotateCw,
  Search,
  Check,
  Copy,
} from 'lucide-react';
import {
  PipelineExecutionModel,
  PipelineStageExecutionModel,
  StageStatus,
} from '../types/pipeline.types';

interface PipelineExecutionDashboardProps {
  execution: PipelineExecutionModel | null;
  onRefresh: () => void;
  onTriggerRun: () => void;
}

export const PipelineExecutionDashboard: React.FC<PipelineExecutionDashboardProps> = ({
  execution,
  onRefresh,
  onTriggerRun,
}) => {
  const [selectedStageId, setSelectedStageId] = useState<string>('');
  const [logFilter, setLogFilter] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  if (!execution) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-slate-900 border border-slate-800 rounded-xl text-center">
        <Terminal className="w-10 h-10 text-slate-600 mb-3" />
        <h3 className="text-sm font-semibold text-slate-200">No Pipeline Execution Selected</h3>
        <p className="text-xs text-slate-500 max-w-sm mt-1 mb-4">
          Select an execution from the catalog or trigger a new automated pipeline run.
        </p>
        <button
          onClick={onTriggerRun}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 transition"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Trigger New Execution</span>
        </button>
      </div>
    );
  }

  const stages = execution.stageExecutions || [];
  const activeStage = stages.find((s) => s.id === selectedStageId) || stages[0];

  const getStatusBadge = (status: StageStatus) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="flex items-center gap-1 text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded text-xs font-medium border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5" /> Success
          </span>
        );
      case 'FAILED':
        return (
          <span className="flex items-center gap-1 text-red-400 bg-red-500/10 px-2 py-0.5 rounded text-xs font-medium border border-red-500/30">
            <XCircle className="w-3.5 h-3.5" /> Failed
          </span>
        );
      case 'RUNNING':
        return (
          <span className="flex items-center gap-1 text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded text-xs font-medium border border-blue-500/30 animate-pulse">
            <Clock className="w-3.5 h-3.5 animate-spin" /> Running
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 text-slate-400 bg-slate-800 px-2 py-0.5 rounded text-xs font-medium">
            {status}
          </span>
        );
    }
  };

  const handleCopyLogs = () => {
    if (activeStage?.logs) {
      navigator.clipboard.writeText(activeStage.logs);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const filteredLogs = (activeStage?.logs || '')
    .split('\n')
    .filter((line) => !logFilter || line.toLowerCase().includes(logFilter.toLowerCase()))
    .join('\n');

  return (
    <div className="space-y-4">
      {/* Execution Summary Bar */}
      <div className="flex flex-wrap items-center justify-between p-4 bg-slate-900 border border-slate-800 rounded-xl gap-4">
        <div className="flex items-center gap-4">
          <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-400 font-mono text-sm font-semibold">
            #{execution.executionNumber}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold text-white">{execution.pipelineName}</span>
              {getStatusBadge(execution.status)}
              {execution.evidenceGatePassed ? (
                <span className="flex items-center gap-1 text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded text-xs font-medium border border-emerald-500/30">
                  <ShieldCheck className="w-3.5 h-3.5" /> Evidence Gate PASSED
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded text-xs font-medium border border-amber-500/30">
                  <ShieldAlert className="w-3.5 h-3.5" /> Evidence Gate BLOCKED
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400 mt-1">
              <span className="flex items-center gap-1">
                <GitBranch className="w-3 h-3 text-slate-500" /> {execution.branch}
              </span>
              <span className="flex items-center gap-1 font-mono">
                <GitCommit className="w-3 h-3 text-slate-500" /> {execution.commitSha.substring(0, 8)}
              </span>
              <span>Trigger: {execution.triggerType} ({execution.triggeredBy})</span>
              {execution.durationMs && (
                <span>Duration: {(execution.durationMs / 1000).toFixed(1)}s</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white transition"
            title="Refresh status"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            onClick={onTriggerRun}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 transition"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Re-run Pipeline</span>
          </button>
        </div>
      </div>

      {/* Stage Flow & Terminal Grid */}
      <div className="grid grid-cols-12 gap-4">
        {/* Left: Stage Step List */}
        <div className="col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-2 py-1">
            Pipeline Stages ({stages.length})
          </h4>
          <div className="space-y-1">
            {stages.map((stage: PipelineStageExecutionModel) => {
              const isSelected = activeStage?.id === stage.id;
              return (
                <button
                  key={stage.id}
                  onClick={() => setSelectedStageId(stage.id)}
                  className={`w-full text-left p-3 rounded-lg border transition flex items-center justify-between ${
                    isSelected
                      ? 'bg-blue-500/10 border-blue-500/40 text-white'
                      : 'bg-slate-950/60 border-slate-800/80 text-slate-300 hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 flex items-center justify-center rounded-full bg-slate-800 text-[10px] font-mono text-slate-400">
                      {stage.stageOrder}
                    </span>
                    <span className="text-xs font-medium">{stage.stageName}</span>
                  </div>
                  <div>{getStatusBadge(stage.status)}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Stage Terminal & Logs */}
        <div className="col-span-8 bg-slate-950 border border-slate-800 rounded-xl flex flex-col overflow-hidden h-[540px]">
          {/* Terminal Top Bar */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/80 border-b border-slate-800 text-xs">
            <div className="flex items-center gap-2 font-mono text-slate-300">
              <Terminal className="w-4 h-4 text-emerald-400" />
              <span>{activeStage?.stageName || 'Terminal Logs'}</span>
              {activeStage?.durationMs && (
                <span className="text-slate-500">({(activeStage.durationMs / 1000).toFixed(2)}s)</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2 top-2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Filter logs..."
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                  className="pl-7 pr-2 py-1 bg-slate-950 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-blue-500 w-36"
                />
              </div>
              <button
                onClick={handleCopyLogs}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                title="Copy logs"
              >
                {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Terminal Console Stream */}
          <div className="flex-1 p-4 font-mono text-xs text-slate-300 overflow-y-auto space-y-1 bg-black/60 selection:bg-blue-600">
            {filteredLogs ? (
              filteredLogs.split('\n').map((line, idx) => (
                <div
                  key={idx}
                  className={`leading-relaxed ${
                    line.includes('[ERROR]') || line.includes('FAILED')
                      ? 'text-red-400 font-semibold'
                      : line.includes('[SUCCESS]') || line.includes('PASSED')
                      ? 'text-emerald-400'
                      : line.includes('[WARN]')
                      ? 'text-yellow-400'
                      : 'text-slate-300'
                  }`}
                >
                  <span className="text-slate-600 select-none mr-3">{idx + 1}</span>
                  {line}
                </div>
              ))
            ) : (
              <div className="text-slate-600 italic">No output logged for this stage.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

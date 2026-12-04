import React, { useState } from 'react';
import { GitCompare, CheckCircle2, AlertTriangle, AlertCircle, RefreshCw, ShieldCheck, Search } from 'lucide-react';

interface FindingSummary {
  id?: string;
  ruleId: string;
  title: string;
  filePath: string;
  severity: string;
  cwe?: string;
  status?: string;
}

interface BaselineComparisonViewProps {
  baselineCommitSha: string;
  currentCommitSha: string;
  totalBaselineFindings: number;
  totalCurrentFindings: number;
  resolvedFindings: FindingSummary[];
  newFindings: FindingSummary[];
  existingFindings: FindingSummary[];
  severityChangedFindings: FindingSummary[];
  acceptedRiskFindings: FindingSummary[];
  onSelectFinding?: (finding: FindingSummary) => void;
}

export const BaselineComparisonView: React.FC<BaselineComparisonViewProps> = ({
  baselineCommitSha,
  currentCommitSha,
  totalBaselineFindings,
  totalCurrentFindings,
  resolvedFindings,
  newFindings,
  existingFindings,
  severityChangedFindings,
  acceptedRiskFindings,
  onSelectFinding,
}) => {
  const [activeTab, setActiveTab] = useState<'resolved' | 'new' | 'existing' | 'severity' | 'accepted'>('resolved');
  const [searchTerm, setSearchTerm] = useState('');

  const getList = () => {
    switch (activeTab) {
      case 'resolved':
        return resolvedFindings;
      case 'new':
        return newFindings;
      case 'existing':
        return existingFindings;
      case 'severity':
        return severityChangedFindings;
      case 'accepted':
        return acceptedRiskFindings;
      default:
        return resolvedFindings;
    }
  };

  const filtered = getList().filter(
    (f) =>
      f.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.ruleId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      f.filePath.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-[#FF3B3B]" />
            <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
              Differential Security Baseline
            </span>
          </div>
          <h3 className="text-lg font-bold text-white mt-1">Pre- vs. Post-Remediation Verification Baseline</h3>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          <div className="bg-[#161B22] px-3 py-1.5 rounded-lg border border-zinc-800 text-zinc-400">
            Baseline: <span className="text-zinc-200">{baselineCommitSha.substring(0, 8)}</span> ({totalBaselineFindings})
          </div>
          <span className="text-zinc-600">→</span>
          <div className="bg-[#161B22] px-3 py-1.5 rounded-lg border border-zinc-800 text-zinc-400">
            Current: <span className="text-emerald-400">{currentCommitSha.substring(0, 8)}</span> ({totalCurrentFindings})
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 flex-wrap border-b border-zinc-800 pb-3">
        <button
          onClick={() => setActiveTab('resolved')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'resolved'
              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-600/50'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Resolved Fixed ({resolvedFindings.length})
        </button>

        <button
          onClick={() => setActiveTab('new')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'new'
              ? 'bg-rose-950/60 text-rose-300 border border-rose-600/50'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5" />
          New Regressions ({newFindings.length})
        </button>

        <button
          onClick={() => setActiveTab('existing')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'existing'
              ? 'bg-zinc-800 text-white border border-zinc-600'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
          }`}
        >
          Existing Unchanged ({existingFindings.length})
        </button>

        <button
          onClick={() => setActiveTab('severity')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'severity'
              ? 'bg-amber-950/60 text-amber-300 border border-amber-600/50'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Severity Changed ({severityChangedFindings.length})
        </button>

        <button
          onClick={() => setActiveTab('accepted')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'accepted'
              ? 'bg-zinc-800 text-zinc-300 border border-zinc-600'
              : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Accepted Risk ({acceptedRiskFindings.length})
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-2.5 text-zinc-500" />
        <input
          type="text"
          placeholder="Filter findings by title, rule, or file path..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-[#161B22] border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-rose-500"
        />
      </div>

      {/* Findings List */}
      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="text-center py-8 text-xs text-zinc-500 font-mono">
            No findings in this category match your search criteria.
          </div>
        ) : (
          filtered.map((f, i) => (
            <div
              key={i}
              onClick={() => onSelectFinding?.(f)}
              className="flex items-center justify-between p-3 rounded-lg bg-[#161B22] border border-zinc-800 hover:border-zinc-700 cursor-pointer transition-all text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.2 rounded text-[10px] font-mono font-bold ${
                      f.severity === 'CRITICAL' || f.severity === 'HIGH'
                        ? 'bg-rose-950/60 text-rose-400'
                        : 'bg-amber-950/60 text-amber-400'
                    }`}
                  >
                    {f.severity}
                  </span>
                  {f.cwe && <span className="text-zinc-500 font-mono text-[11px]">{f.cwe}</span>}
                  <span className="font-semibold text-zinc-200">{f.title}</span>
                </div>
                <div className="text-zinc-400 font-mono text-[11px]">{f.filePath}</div>
              </div>

              <div className="text-right">
                <span className="text-[11px] font-mono text-zinc-300">{f.ruleId}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

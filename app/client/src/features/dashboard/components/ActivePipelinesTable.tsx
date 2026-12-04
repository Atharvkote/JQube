import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Workflow, ArrowRight, ChevronRight } from 'lucide-react';

interface ActivePipelinesTableProps {
  scans: any[];
}

export function ActivePipelinesTable({ scans }: ActivePipelinesTableProps) {
  const navigate = useNavigate();

  return (
    <div className="bg-[#121620]/90 border border-[#FF3B3B]/20 rounded-2xl p-5 shadow-xl backdrop-blur-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#FF3B3B] font-mono">
            <Workflow className="w-4 h-4" />
            <span>DevSecOps Pipeline Execution Center</span>
          </div>
          <h3 className="text-base font-black text-white mt-0.5">
            Active &amp; Historical Pipeline Executions
          </h3>
        </div>
        <Link
          to="/pipelines"
          className="text-xs font-mono font-bold text-[#FF3B3B] hover:text-white flex items-center gap-1.5 transition-colors"
        >
          <span>View Full Pipeline Execution Center</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Executions Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs font-mono">
          <thead>
            <tr className="border-b border-white/10 text-[#71717A] text-[11px]">
              <th className="py-2.5 px-3">Run ID</th>
              <th className="py-2.5 px-3">Target Repository</th>
              <th className="py-2.5 px-3">Branch / Commit</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Findings</th>
              <th className="py-2.5 px-3">Started</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {scans.slice(0, 6).map((scan) => {
              const runId = scan.jobId || scan.id || 'N/A';
              const isCompleted = scan.status === 'COMPLETED';
              const isFailed = scan.status === 'FAILED';

              return (
                <tr
                  key={runId}
                  className="hover:bg-white/5 transition-colors cursor-pointer group"
                  onClick={() => navigate(`/pipelines/${runId}`)}
                >
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#FF3B3B]" />
                      <span className="font-bold text-white group-hover:text-[#FF3B3B] transition-colors">
                        #{runId.substring(0, 8)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3 font-sans font-bold text-white">
                    {scan.qubeName || 'Primary Workspace'}
                  </td>
                  <td className="py-3 px-3 text-[#A1A1AA]">
                    <span className="text-[#FF3B3B]">{scan.targetBranch || 'main'}</span>
                    <span className="text-[#52525B] ml-1">
                      @{scan.commitSha ? scan.commitSha.substring(0, 7) : 'HEAD'}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isCompleted
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : isFailed
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : 'bg-sky-500/20 text-sky-400 border border-sky-500/30 animate-pulse'
                      }`}
                    >
                      {scan.status || 'QUEUED'}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-white">
                    <span className="font-bold">{scan.findingsCount ?? 0}</span> issues
                  </td>
                  <td className="py-3 px-3 text-[#71717A]">
                    {scan.createdAt ? new Date(scan.createdAt).toLocaleTimeString() : 'Recent'}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/pipelines/${runId}`);
                      }}
                      className="px-2.5 py-1 bg-[#0A0D13] hover:bg-[#FF3B3B] hover:text-white text-[#A1A1AA] border border-white/10 rounded-lg text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                    >
                      <span>Inspect</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              );
            })}

            {scans.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-[#71717A]">
                  No pipeline runs recorded. Trigger a scan from Repositories.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

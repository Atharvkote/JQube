import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  FolderGit2,
  GitBranch,
  Clock,
  RefreshCw,
  Terminal,
  ChevronRight,
  Copy,
  Check,
  ArrowRight,
} from 'lucide-react';

interface ScanHistoryTableProps {
  currentItems: any[];
  totalScansCount: number;
  copiedId: string | null;
  onCopyJobId: (id: string, e: React.MouseEvent) => void;
}

export function ScanHistoryTable({
  currentItems,
  totalScansCount,
  copiedId,
  onCopyJobId,
}: ScanHistoryTableProps) {
  const navigate = useNavigate();

  return (
    <div className="bg-[#12141A]/95 border border-white/[0.08] rounded-xl overflow-hidden shadow-2xl">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr className="bg-[#0D0F14] border-b border-white/[0.06] text-[#71717A] font-bold uppercase tracking-wider text-[10px]">
              <th className="py-3.5 px-5">Job Identifier</th>
              <th className="py-3.5 px-4">Target Repository</th>
              <th className="py-3.5 px-4">Execution Trigger</th>
              <th className="py-3.5 px-4">Duration</th>
              <th className="py-3.5 px-4 text-center">Findings</th>
              <th className="py-3.5 px-4 text-center">Status</th>
              <th className="py-3.5 px-5 text-right">Console Output</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {currentItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-16 text-center text-[#71717A]">
                  <div className="max-w-md mx-auto space-y-3 font-sans">
                    <div className="w-12 h-12 rounded-xl bg-white/[0.03] border border-white/[0.08] mx-auto flex items-center justify-center text-[#52525B]">
                      <Clock className="w-6 h-6 text-[#FF3B3B]" />
                    </div>
                    <h4 className="text-sm font-bold text-white">No Previous Scans Found</h4>
                    <p className="text-xs text-[#52525B]">
                      {totalScansCount === 0
                        ? 'No security scans have run yet. Trigger a manual scan from Repositories or push commits to trigger automated webhooks.'
                        : 'No scan runs match your active search and filter criteria.'}
                    </p>
                    <div className="pt-2">
                      <Link
                        to="/repositories"
                        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#FF3B3B] text-white font-bold text-xs shadow-md shadow-[#FF3B3B]/20 hover:brightness-110"
                      >
                        <span>Go to Repositories</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              currentItems.map((scan) => {
                const shortId = (scan.id || '').length > 12 ? (scan.id || '').substring(0, 8) : scan.id;
                const isCopied = copiedId === scan.id;

                return (
                  <tr
                    key={scan.id}
                    className="hover:bg-white/[0.03] transition-colors group cursor-pointer"
                    onClick={() => navigate(`/pipelines/${scan.id}`)}
                  >
                    {/* Job ID */}
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-1.5">
                        <span
                          title="Click to copy Job ID"
                          onClick={(e) => onCopyJobId(scan.id, e)}
                          className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.08] text-white font-bold group-hover:border-[#FF3B3B]/40 group-hover:text-[#FF3B3B] transition-colors inline-flex items-center gap-1 cursor-copy"
                        >
                          #{shortId}
                          {isCopied ? (
                            <Check className="w-2.5 h-2.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-2.5 h-2.5 text-[#71717A] opacity-0 group-hover:opacity-100 transition-opacity" />
                          )}
                        </span>
                      </div>
                    </td>

                    {/* Repository */}
                    <td className="py-3.5 px-4 font-bold text-white">
                      <div className="flex items-center gap-2">
                        <FolderGit2 className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
                        <span className="truncate max-w-[200px] text-zinc-200 group-hover:text-white transition-colors">
                          {scan.repository}
                        </span>
                        {scan.branch && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-[#0A0D14] border border-white/5 text-[10px] text-[#A1A1AA]">
                            <GitBranch className="w-2.5 h-2.5 text-[#FF3B3B]" />
                            {scan.branch}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Execution Trigger & Time */}
                    <td className="py-3.5 px-4 text-[#A1A1AA]">
                      <div className="font-semibold text-white/90">{scan.trigger}</div>
                      <div className="text-[10px] text-[#71717A] mt-0.5 font-mono">
                        {scan.time}
                      </div>
                    </td>

                    {/* Scan Duration */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-[#A1A1AA] text-xs">
                        <Clock className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                        <span>{scan.duration}</span>
                      </div>
                    </td>

                    {/* Issues Detected */}
                    <td className="py-3.5 px-4 text-center font-bold">
                      {scan.status === 'Scanning' ? (
                        <span className="text-[#FF3B3B] text-[11px] font-mono animate-pulse">Running…</span>
                      ) : scan.totalIssues > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-red-500/10 text-red-400 border border-red-500/25">
                          {scan.totalIssues} issues
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                          Clean (0)
                        </span>
                      )}
                    </td>

                    {/* Execution Status */}
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold rounded-lg border ${
                          scan.status === 'Completed'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : scan.status === 'Scanning'
                            ? 'bg-[#FF3B3B]/10 text-[#FF3B3B] border border-[#FF3B3B]/25 animate-pulse'
                            : 'bg-red-500/10 text-red-400 border-red-500/20'
                        }`}
                      >
                        {scan.status === 'Scanning' ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              scan.status === 'Completed' ? 'bg-emerald-400' : 'bg-red-400'
                            }`}
                          />
                        )}
                        {scan.status}
                      </span>
                    </td>

                    {/* Link to Console Output */}
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/pipelines/${scan.id}`);
                        }}
                        title="Open live / historical terminal console logs"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-[#121620] hover:bg-[#FF3B3B] border border-[#FF3B3B]/35 hover:border-[#FF3B3B] transition-all cursor-pointer shadow-md shadow-[#FF3B3B]/10 hover:shadow-[#FF3B3B]/25"
                      >
                        <Terminal className="w-3.5 h-3.5 text-[#FF3B3B] group-hover:text-white transition-colors" />
                        <span>Console Output</span>
                        <ChevronRight className="w-3 h-3 text-[#A1A1AA]" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

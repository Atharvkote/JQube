// JQube — Scan History Page — Enterprise Dark Obsidian Cyber UI

import { useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '@/hooks';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Clock,
  RefreshCw,
  FolderGit2,
  Terminal,
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  Zap,
  Activity,
  Layers,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  Filter,
  Play,
  ArrowRight,
} from 'lucide-react';
import Pagination from '@/components/common/pagination';

export default function ScanHistory() {
  const navigate = useNavigate();
  const { scanHistory, refreshScans, scanLoading } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const itemsPerPage = 8;

  const handleRefresh = async () => {
    if (refreshScans) {
      setIsRefreshing(true);
      await refreshScans();
      setTimeout(() => setIsRefreshing(false), 600);
    }
  };

  const filteredHistory = useMemo(() => {
    return scanHistory.filter((scan) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        (scan.id || '').toLowerCase().includes(q) ||
        (scan.repository || '').toLowerCase().includes(q) ||
        (scan.trigger || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || scan.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [scanHistory, searchTerm, statusFilter]);

  const totalPages = Math.ceil(filteredHistory.length / itemsPerPage) || 1;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredHistory.slice(indexOfFirstItem, indexOfLastItem);

  // Summary Metrics
  const completedCount = scanHistory.filter((s) => s.status === 'Completed').length;
  const scanningCount = scanHistory.filter((s) => s.status === 'Scanning').length;
  const totalFindingsAcrossScans = scanHistory.reduce((acc, s) => acc + (s.totalIssues || 0), 0);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-5"
      >
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#FF3B3B]/10 border border-[#FF3B3B]/25 text-[10px] font-black uppercase tracking-widest text-[#FF3B3B] mb-2.5">
            <Terminal className="w-3 h-3" />
            <span>Audit Trail &amp; Telemetry</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-white flex items-center gap-3">
            <div className="p-2 bg-[#FF3B3B]/10 rounded-xl border border-[#FF3B3B]/20 text-[#FF3B3B]">
              <Clock className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
            Scan History
          </h1>
          <p className="text-xs text-[#71717A] mt-1.5 font-medium">
            {scanHistory.length} scan jobs executed across all repositories
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing || scanLoading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#12141A] border border-white/[0.08] hover:border-white/20 text-xs text-[#A1A1AA] hover:text-white transition-all cursor-pointer"
            title="Refresh scan history"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || scanLoading ? 'animate-spin text-[#FF3B3B]' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            to="/repositories"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000]
                      hover:brightness-110 text-white font-black text-xs uppercase tracking-wider transition-all duration-200
                      shadow-lg shadow-[#FF3B3B]/20 hover:shadow-[#FF3B3B]/35 active:translate-y-0"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Run New Scan</span>
          </Link>
        </div>
      </motion.div>

      {/* Metric Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Scans</span>
            <Layers className="w-4 h-4 text-[#A1A1AA]" />
          </div>
          <div className="text-2xl font-black text-white">{scanHistory.length}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Recorded scan executions</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">Completed</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">{completedCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Scanned with full artifact output</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">In Progress</span>
            <Activity className="w-4 h-4 text-[#FF3B3B]" />
          </div>
          <div className="text-2xl font-black text-[#FF3B3B]">{scanningCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Active or queued in pipeline</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">Findings Total</span>
            <ShieldAlert className="w-4 h-4 text-orange-400" />
          </div>
          <div className="text-2xl font-black text-white">{totalFindingsAcrossScans}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Security vulnerabilities identified</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between p-3 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by job ID, repo, trigger..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-[#0D0F14] border border-white/[0.08] text-xs text-white placeholder-[#52525B]
                       focus:outline-none focus:border-[#FF3B3B]/40 focus:ring-1 focus:ring-[#FF3B3B]/20 transition-all"
          />
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          {['All', 'Completed', 'Scanning', 'Failed'].map((status) => (
            <button
              key={status}
              onClick={() => {
                setStatusFilter(status);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${statusFilter === status
                ? 'bg-[#FF3B3B] text-white shadow-md shadow-[#FF3B3B]/20'
                : 'bg-[#0D0F14] text-[#71717A] hover:text-white border border-white/[0.06]'
                }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* History Table */}
      <div className="bg-[#12141A]/95 border border-white/[0.08] rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D0F14] border-b border-white/[0.06] text-[#52525B] font-black uppercase tracking-widest text-[10px]">
                <th className="py-3.5 px-5">Job Identifier</th>
                <th className="py-3.5 px-4">Target Repository</th>
                <th className="py-3.5 px-4">Execution Trigger</th>
                <th className="py-3.5 px-4">Duration</th>
                <th className="py-3.5 px-4 text-center">Findings</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-5 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {currentItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-[#71717A]">
                    <div className="max-w-md mx-auto space-y-3">
                      <div className="w-12 h-12 rounded-xl bg-white/[0.03] border border-white/[0.08] mx-auto flex items-center justify-center text-[#52525B]">
                        <Clock className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-white">No scan jobs found</h4>
                      <p className="text-xs text-[#52525B]">
                        {scanHistory.length === 0
                          ? 'No security scans have run yet. Trigger a manual scan from Repositories or push commits to trigger automated webhooks.'
                          : 'No scan runs match your active search filters.'}
                      </p>
                      {scanHistory.length === 0 && (
                        <div className="pt-2">
                          <Link
                            to="/repositories"
                            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#FF3B3B] text-white font-bold text-xs shadow-md shadow-[#FF3B3B]/20 hover:brightness-110"
                          >
                            <span>Go to Repositories</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                currentItems.map((scan) => {
                  const shortId = (scan.id || '').length > 12 ? (scan.id || '').substring(0, 8) : scan.id;
                  return (
                    <tr
                      key={scan.id}
                      className="hover:bg-white/[0.02] transition-colors group"
                    >
                      {/* Job ID */}
                      <td className="py-3.5 px-5 font-mono text-[11px] text-[#A1A1AA]">
                        <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.06] text-white font-bold group-hover:border-[#FF3B3B]/30 group-hover:text-[#FF3B3B] transition-colors">
                          #{shortId}
                        </span>
                      </td>

                      {/* Repository */}
                      <td className="py-3.5 px-4 font-bold text-white">
                        <div className="flex items-center gap-2">
                          <FolderGit2 className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
                          <span className="truncate max-w-[200px]">{scan.repository}</span>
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
                        <div className="flex items-center gap-1.5 text-[#A1A1AA] font-mono text-xs">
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
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold rounded-lg border ${scan.status === 'Completed'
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
                              className={`w-1.5 h-1.5 rounded-full ${scan.status === 'Completed' ? 'bg-emerald-400' : 'bg-red-400'}`}
                            />
                          )}
                          {scan.status}
                        </span>
                      </td>

                      {/* Inspect Link */}
                      <td className="py-3.5 px-5 text-right">
                        <button
                          onClick={() => {
                            // If qubeId is known, navigate to scan-qube, else fallback to scan details
                            const targetQube = scan.repository;
                            navigate(`/scan-qube`);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#A1A1AA] hover:text-white bg-white/[0.03] hover:bg-[#FF3B3B]/15 border border-white/[0.08] hover:border-[#FF3B3B]/30 transition-all cursor-pointer"
                        >
                          <span>Console</span>
                          <ChevronRight className="w-3 h-3" />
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

      {/* Pagination */}
      {totalPages > 1 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(page) => setCurrentPage(page)}
        />
      )}
    </div>
  );
}

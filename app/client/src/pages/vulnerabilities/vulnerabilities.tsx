// JQube — Vulnerabilities Page — Enterprise Dark Obsidian Cyber UI

import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/hooks';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Cpu,
  Shield,
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  AlertTriangle,
  Info,
  Terminal,
  RefreshCw,
  FolderGit2,
  FileCode,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Sparkles,
} from 'lucide-react';

export default function Vulnerabilities() {
  const { vulnerabilities, refreshVulnerabilities } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const itemsPerPage = 8;

  const handleRefresh = async () => {
    if (refreshVulnerabilities) {
      setIsRefreshing(true);
      await refreshVulnerabilities();
      setTimeout(() => setIsRefreshing(false), 600);
    }
  };

  const filteredVulns = useMemo(() => {
    return vulnerabilities.filter((vuln) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        (vuln.id || '').toLowerCase().includes(q) ||
        (vuln.cve || '').toLowerCase().includes(q) ||
        (vuln.cwe || '').toLowerCase().includes(q) ||
        (vuln.fileName || '').toLowerCase().includes(q) ||
        (vuln.repository || '').toLowerCase().includes(q) ||
        (vuln.description || '').toLowerCase().includes(q);
      const matchesSeverity =
        severityFilter === 'All' || vuln.severity === severityFilter;
      const matchesStatus =
        statusFilter === 'All' || vuln.status === statusFilter;
      return matchesSearch && matchesSeverity && matchesStatus;
    });
  }, [vulnerabilities, searchTerm, severityFilter, statusFilter]);

  const totalPages = Math.ceil(filteredVulns.length / itemsPerPage) || 1;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredVulns.slice(indexOfFirstItem, indexOfLastItem);

  // Derived counts
  const criticalCount = vulnerabilities.filter((v) => v.severity === 'Critical').length;
  const highCount = vulnerabilities.filter((v) => v.severity === 'High').length;
  const mediumCount = vulnerabilities.filter((v) => v.severity === 'Medium').length;
  const lowCount = vulnerabilities.filter((v) => v.severity === 'Low').length;
  const openCount = vulnerabilities.filter((v) => v.status === 'Open').length;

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
            <span>Threat Intelligence</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-white flex items-center gap-3">
            <div className="p-2 bg-[#FF3B3B]/10 rounded-xl border border-[#FF3B3B]/20 text-[#FF3B3B]">
              <ShieldAlert className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
            Detected Vulnerabilities
          </h1>
          <p className="text-xs text-[#71717A] mt-1.5 font-medium">
            {vulnerabilities.length} security findings discovered by automated SAST, secret, and SCA engines
          </p>
        </div>

        {/* Right Header Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#12141A] border border-white/[0.08] hover:border-white/20 text-xs text-[#A1A1AA] hover:text-white transition-all cursor-pointer"
            title="Refresh findings"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#FF3B3B]' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            to="/scan-qube"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000]
                      hover:brightness-110 text-white font-black text-xs uppercase tracking-wider transition-all duration-200
                      shadow-lg shadow-[#FF3B3B]/20 hover:shadow-[#FF3B3B]/35 active:translate-y-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Active Scans</span>
          </Link>
        </div>
      </motion.div>

      {/* Severity Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-red-500/20 backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-red-400">Critical</span>
            <ShieldX className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-black text-red-400">{criticalCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">CVSS 9.0 - 10.0</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-orange-500/20 backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400">High</span>
            <AlertTriangle className="w-4 h-4 text-orange-400" />
          </div>
          <div className="text-2xl font-black text-orange-400">{highCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">CVSS 7.0 - 8.9</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-amber-500/20 backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Medium</span>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black text-amber-400">{mediumCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">CVSS 4.0 - 6.9</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-blue-500/20 backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Low</span>
            <Info className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-blue-400">{lowCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">CVSS 0.1 - 3.9</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">Unresolved</span>
            <Shield className="w-4 h-4 text-[#A1A1AA]" />
          </div>
          <div className="text-2xl font-black text-white">{openCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Open threat findings</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between p-3 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search CVE, CWE, file path, repository, rule..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-[#0D0F14] border border-white/[0.08] text-xs text-white placeholder-[#52525B]
                       focus:outline-none focus:border-[#FF3B3B]/40 focus:ring-1 focus:ring-[#FF3B3B]/20 transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Severity pills */}
          <div className="flex items-center gap-1">
            {['All', 'Critical', 'High', 'Medium', 'Low'].map((sev) => (
              <button
                key={sev}
                onClick={() => {
                  setSeverityFilter(sev);
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${severityFilter === sev
                  ? 'bg-[#FF3B3B] text-white shadow-sm'
                  : 'bg-[#0D0F14] text-[#71717A] hover:text-white border border-white/[0.06]'
                  }`}
              >
                {sev}
              </button>
            ))}
          </div>

          {/* Status selector */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-1 rounded-lg bg-[#0D0F14] border border-white/[0.08] text-xs text-white focus:outline-none focus:border-[#FF3B3B]/40 cursor-pointer"
          >
            <option value="All">All Statuses</option>
            <option value="Open">Open</option>
            <option value="Remediated">Remediated</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-[#12141A]/95 border border-white/[0.08] rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0D0F14] border-b border-white/[0.06] text-[#52525B] font-black uppercase tracking-widest text-[10px]">
                <th className="py-3.5 px-5">Severity</th>
                <th className="py-3.5 px-4">Threat / Identifier</th>
                <th className="py-3.5 px-4">Repository</th>
                <th className="py-3.5 px-4">File Location</th>
                <th className="py-3.5 px-4 text-center">CVSS</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {currentItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-[#71717A]">
                    <div className="max-w-md mx-auto space-y-3">
                      <div className="w-12 h-12 rounded-xl bg-white/[0.03] border border-white/[0.08] mx-auto flex items-center justify-center text-emerald-400">
                        <ShieldCheck className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-white">No vulnerabilities found</h4>
                      <p className="text-xs text-[#52525B]">
                        {vulnerabilities.length === 0
                          ? 'All active repositories are currently free of open vulnerabilities or have not been scanned yet.'
                          : 'No vulnerabilities match your search query and filters.'}
                      </p>
                      {vulnerabilities.length === 0 && (
                        <div className="pt-2">
                          <Link
                            to="/repositories"
                            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#FF3B3B] text-white font-bold text-xs shadow-md shadow-[#FF3B3B]/20 hover:brightness-110"
                          >
                            <span>Scan Codebases</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                currentItems.map((vuln) => (
                  <tr
                    key={vuln.id}
                    className="hover:bg-white/[0.02] transition-colors group"
                  >
                    {/* Severity Badge */}
                    <td className="py-3.5 px-5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-black rounded-lg border uppercase tracking-wider ${vuln.severity === 'Critical'
                          ? 'bg-red-500/15 text-red-400 border-red-500/30'
                          : vuln.severity === 'High'
                            ? 'bg-orange-500/15 text-orange-400 border-orange-500/30'
                            : vuln.severity === 'Medium'
                              ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                              : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                          }`}
                      >
                        {vuln.severity === 'Critical' && <ShieldX className="w-3 h-3" />}
                        {vuln.severity === 'High' && <AlertTriangle className="w-3 h-3" />}
                        {vuln.severity === 'Medium' && <ShieldAlert className="w-3 h-3" />}
                        {vuln.severity === 'Low' && <Info className="w-3 h-3" />}
                        <span>{vuln.severity}</span>
                      </span>
                    </td>

                    {/* Threat Title & CVE / Rule */}
                    <td className="py-3.5 px-4 max-w-[260px]">
                      <div className="font-bold text-white truncate group-hover:text-[#FF3B3B] transition-colors">
                        {vuln.risk || vuln.description}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[#71717A] font-mono">
                        {vuln.cve && vuln.cve !== 'N/A' && (
                          <span className="text-[#FF3B3B] font-bold">{vuln.cve}</span>
                        )}
                        <span>{vuln.cwe}</span>
                      </div>
                    </td>

                    {/* Repository */}
                    <td className="py-3.5 px-4 font-bold text-white max-w-[140px] truncate">
                      <div className="flex items-center gap-1.5">
                        <FolderGit2 className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                        <span className="truncate">{vuln.repository}</span>
                      </div>
                    </td>

                    {/* File & Line */}
                    <td className="py-3.5 px-4 font-medium text-[#A1A1AA] max-w-[180px]">
                      <div className="flex items-center gap-1.5 truncate font-mono text-[11px]">
                        <FileCode className="w-3 h-3 text-[#71717A] shrink-0" />
                        <span className="truncate">{vuln.fileName}</span>
                      </div>
                      <div className="text-[10px] text-[#52525B] font-mono mt-0.5">
                        Line {vuln.lineNumber}
                      </div>
                    </td>

                    {/* CVSS Score */}
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-mono font-black rounded ${vuln.cvss >= 9.0
                          ? 'text-red-400 bg-red-500/10'
                          : vuln.cvss >= 7.0
                            ? 'text-orange-400 bg-orange-500/10'
                            : vuln.cvss >= 4.0
                              ? 'text-amber-400 bg-amber-500/10'
                              : 'text-blue-400 bg-blue-500/10'
                          }`}
                      >
                        {vuln.cvss.toFixed(1)}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-lg ${vuln.status === 'Open'
                          ? 'bg-[#FF3B3B]/10 text-[#FF3B3B]'
                          : 'bg-emerald-500/10 text-emerald-400'
                          }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${vuln.status === 'Open' ? 'bg-[#FF3B3B]' : 'bg-emerald-400'}`}
                        />
                        {vuln.status}
                      </span>
                    </td>

                    {/* Quick Actions */}
                    <td className="py-3.5 px-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/vulnerabilities/${vuln.id}`}
                          className="px-2.5 py-1 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-[#A1A1AA] hover:text-white rounded-lg border border-white/[0.08] transition-all"
                        >
                          Details
                        </Link>
                        {vuln.status === 'Open' && (
                          <Link
                            to={`/ai-remediation/${vuln.id}`}
                            className="p-1.5 bg-[#FF3B3B] hover:bg-[#FF3B3B]/90 text-white rounded-lg transition-colors shadow-md shadow-[#FF3B3B]/20"
                            title="Remediate with JQube AI"
                          >
                            <Cpu className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex justify-end pt-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 bg-[#0D0F14] border border-white/[0.08] rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Previous
            </button>
            {[...Array(totalPages)].map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentPage(i + 1)}
                className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${currentPage === i + 1
                  ? 'bg-[#FF3B3B] text-white shadow-sm'
                  : 'bg-[#0D0F14] border border-white/[0.08] text-[#A1A1AA] hover:text-white'
                  }`}
              >
                {i + 1}
              </button>
            ))}
            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 bg-[#0D0F14] border border-white/[0.08] rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

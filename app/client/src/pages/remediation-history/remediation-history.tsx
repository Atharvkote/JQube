// JQube — Remediation History Page (TSX)
// Loads real remediation candidates and audit history from Server API

import { useState, useEffect } from 'react';
import {
  History as HistoryIcon,
  Code2,
  CheckCircle2,
  XCircle,
  GitPullRequest,
  Search,
  ExternalLink,
  Eye,
  X,
  RefreshCw,
  FileCode,
  ShieldCheck,
} from 'lucide-react';
import { remediationService, RemediationCandidate } from '@/services/remediation-service';
import DiffViewer from '@/components/common/diff-viewer';
import { toast } from 'sonner';

export default function RemediationHistory() {
  const [history, setHistory] = useState<RemediationCandidate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedRecord, setSelectedRecord] = useState<RemediationCandidate | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    async function loadHistory() {
      setLoading(true);
      try {
        const data = await remediationService.getRemediationHistory();
        setHistory(data);
      } catch (err: any) {
        console.error('Failed to load remediation history:', err);
        toast.error('Failed to load remediation history');
      } finally {
        setLoading(false);
      }
    }
    loadHistory();
  }, []);

  const filteredHistory = history.filter((item) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      (item.qubeName || '').toLowerCase().includes(term) ||
      (item.title || '').toLowerCase().includes(term) ||
      (item.filePath || '').toLowerCase().includes(term) ||
      (item.findingTitle || '').toLowerCase().includes(term);

    const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-wide flex items-center gap-2.5">
            <HistoryIcon className="w-6 h-6 text-[#FF3B3B]" /> Remediation History & Audit
          </h1>
          <p className="text-xs text-[#A1A1AA] mt-1 font-mono">
            Immutable audit record of all AI-generated candidate patches, verification runs, approvals, and PR workflows.
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 bg-[#151922] border border-[#FF3B3B]/15 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Search by repo, file, rule, or title..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-[#0F1117] border border-[#FF3B3B]/15 rounded-xl text-xs text-white placeholder-[#71717A] focus:outline-none focus:border-[#FF3B3B]"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-[#0F1117] border border-[#FF3B3B]/15 rounded-xl text-xs text-white focus:outline-none focus:border-[#FF3B3B] font-mono"
          >
            <option value="All">All Statuses</option>
            <option value="PATCH_READY">PATCH_READY</option>
            <option value="VERIFYING">VERIFYING</option>
            <option value="APPROVED">APPROVED</option>
            <option value="PR_CREATED">PR_CREATED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="py-24 text-center text-xs text-[#71717A] flex items-center justify-center gap-2 font-mono bg-[#151922] rounded-2xl border border-white/5">
          <RefreshCw className="w-4 h-4 animate-spin text-[#FF3B3B]" /> Loading Remediation History...
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="p-16 text-center bg-[#151922] border border-white/5 rounded-2xl text-xs text-[#71717A] font-mono space-y-2">
          <Code2 className="w-8 h-8 text-[#71717A] mx-auto opacity-40" />
          <p>No remediation candidates found matching filters.</p>
        </div>
      ) : (
        <div className="bg-[#151922] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="divide-y divide-white/5">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                className="p-5 hover:bg-white/[0.02] transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold text-white bg-[#0E121A] border border-white/10">
                      {item.qubeName}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      item.status === 'PR_CREATED'
                        ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20'
                        : item.status === 'APPROVED'
                        ? 'text-blue-400 bg-blue-500/10 border border-blue-500/20'
                        : item.status === 'REJECTED'
                        ? 'text-rose-400 bg-rose-500/10 border border-rose-500/20'
                        : 'text-amber-400 bg-amber-500/10 border border-amber-500/20'
                    }`}>
                      {item.status}
                    </span>
                    <span className="text-[10px] text-[#71717A] font-mono">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white line-clamp-1">{item.title}</h3>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#A1A1AA]">
                    <span className="flex items-center gap-1">
                      <FileCode className="w-3.5 h-3.5 text-[#71717A]" /> {item.filePath}
                    </span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Gate: {item.verificationStatus}
                    </span>
                    {item.pullRequestNumber && (
                      <span className="text-emerald-400 font-bold">
                        PR #{item.pullRequestNumber}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setSelectedRecord(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0E121A] hover:bg-white/5 border border-white/10 rounded-xl transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#FF3B3B]" /> View Diff
                  </button>
                  {item.pullRequestUrl && (
                    <a
                      href={item.pullRequestUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-xl transition-colors"
                    >
                      PR <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Diff Inspector Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#151922] border border-[#FF3B3B]/20 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-white/10 bg-[#0E121A]">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-[#FF3B3B]" /> {selectedRecord.title}
                </h3>
                <p className="text-xs text-[#71717A] font-mono mt-0.5">
                  File: {selectedRecord.filePath} | Model: {selectedRecord.modelProvider}
                </p>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="p-1.5 text-[#71717A] hover:text-white rounded-lg hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto custom-scrollbar flex-1 space-y-4">
              <div className="p-3 bg-[#0E121A] border-l-2 border-[#FF3B3B] rounded-r-xl text-xs text-[#A1A1AA]">
                <span className="text-white font-semibold">Rationale: </span>
                {selectedRecord.rationale}
              </div>

              <DiffViewer
                oldCode={selectedRecord.originalCode}
                newCode={selectedRecord.patchedCode}
                fileName={selectedRecord.filePath}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

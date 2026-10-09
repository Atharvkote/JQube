// JQube — Pull Requests Page (TSX)
// Loads real remediation pull requests from Server API

import { useState, useEffect } from 'react';
import { Search, ExternalLink, GitBranch, FolderGit, GitPullRequest, RefreshCw } from 'lucide-react';
import { remediationService, RemediationCandidate } from '@/services/remediation-service';
import Pagination from '@/components/common/pagination';
import { toast } from 'sonner';

export default function PullRequests() {
  const [prs, setPrs] = useState<RemediationCandidate[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  useEffect(() => {
    async function loadPRs() {
      setLoading(true);
      try {
        const data = await remediationService.getPullRequests();
        setPrs(data);
      } catch (err: any) {
        console.error('Failed to load pull requests:', err);
        toast.error('Failed to load pull requests');
      } finally {
        setLoading(false);
      }
    }
    loadPRs();
  }, []);

  const filteredPrs = prs.filter((pr) => {
    const term = searchTerm.toLowerCase();
    return (
      (pr.title || '').toLowerCase().includes(term) ||
      (pr.qubeName || '').toLowerCase().includes(term) ||
      (pr.branchName || '').toLowerCase().includes(term) ||
      (pr.pullRequestNumber || '').includes(term)
    );
  });

  const totalPages = Math.ceil(filteredPrs.length / itemsPerPage) || 1;
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredPrs.slice(indexOfFirstItem, indexOfLastItem);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Filter Controls */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-white tracking-wide flex items-center gap-2">
            <GitPullRequest className="w-5 h-5 text-[#FF3B3B]" /> Automated Remediation Pull Requests
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-1 font-mono">
            Tracks all remediation branches and GitHub pull requests opened following Evidence Gate verification.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by title, repo, PR #..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 bg-[#0F1117] border border-[#FF3B3B]/15 rounded-xl text-xs text-white placeholder-[#71717A] focus:outline-none focus:border-[#FF3B3B]"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-24 text-center text-xs text-[#71717A] flex items-center justify-center gap-2 font-mono bg-[#151922] rounded-2xl border border-white/5">
          <RefreshCw className="w-4 h-4 animate-spin text-[#FF3B3B]" /> Loading Pull Requests...
        </div>
      ) : filteredPrs.length === 0 ? (
        <div className="p-16 text-center bg-[#151922] border border-white/5 rounded-2xl text-xs text-[#71717A] font-mono space-y-2">
          <GitPullRequest className="w-8 h-8 text-[#71717A] mx-auto opacity-40" />
          <p>No remediation pull requests found.</p>
          <p className="text-[11px] text-[#52525B]">Approve a candidate patch in the AI Remediation Studio to create your first PR.</p>
        </div>
      ) : (
        <div className="bg-[#151922] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
          <div className="divide-y divide-white/5">
            {currentItems.map((pr) => (
              <div key={pr.id} className="p-5 hover:bg-white/[0.02] transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold text-[#FF3B3B] bg-[#FF3B3B]/10 border border-[#FF3B3B]/20">
                      PR #{pr.pullRequestNumber}
                    </span>
                    <span className="text-xs font-mono font-semibold text-white">
                      {pr.qubeName}
                    </span>
                    <span className="text-[10px] text-[#71717A] font-mono">
                      {new Date(pr.updatedAt || pr.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white line-clamp-1">{pr.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#A1A1AA]">
                    <span className="flex items-center gap-1">
                      <GitBranch className="w-3.5 h-3.5 text-[#FF3B3B]" /> {pr.branchName}
                    </span>
                    {pr.commitSha && (
                      <span className="text-[#71717A]">
                        Commit: {pr.commitSha.substring(0, 8)}
                      </span>
                    )}
                    <span className="text-[#71717A]">
                      File: {pr.filePath}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {pr.pullRequestUrl ? (
                    <a
                      href={pr.pullRequestUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#FF3B3B] hover:bg-[#E03434] rounded-xl transition-all shadow-lg shadow-[#FF3B3B]/20"
                    >
                      GitHub PR <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="text-xs font-mono text-amber-400">Branch Created</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="p-4 border-t border-white/5 flex justify-end">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

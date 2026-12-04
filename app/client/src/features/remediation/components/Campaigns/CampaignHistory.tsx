import React from 'react';
import { RefreshCw } from 'lucide-react';
import { RemediationCandidate } from '../../services/remediation.service';

interface CampaignHistoryProps {
  allCandidates: RemediationCandidate[];
  loadData: () => void;
  handleSelectCandidate: (candidate: RemediationCandidate) => void;
  setActiveTab: (tab: 'launchpad' | 'workspace' | 'history') => void;
}

export const CampaignHistory: React.FC<CampaignHistoryProps> = ({
  allCandidates,
  loadData,
  handleSelectCandidate,
  setActiveTab,
}) => {
  return (
    <div className="bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-5 shadow-xl space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
        <div>
          <h2 className="text-sm font-semibold text-white">Historical Campaigns &amp; Remediation Audit</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Complete traceability of multi-finding patches, cryptographic SHA-256 seals, and delivered PRs.
          </p>
        </div>
        <button
          onClick={loadData}
          className="p-1.5 bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-zinc-800 text-zinc-400 font-mono">
              <th className="py-2.5 px-3">Candidate / Finding</th>
              <th className="py-2.5 px-3">Repository</th>
              <th className="py-2.5 px-3">Target File</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Evidence Gate</th>
              <th className="py-2.5 px-3">Patch Hash</th>
              <th className="py-2.5 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/50">
            {allCandidates.map((candidate) => (
              <tr key={candidate.id} className="hover:bg-zinc-800/20 font-mono">
                <td className="py-2.5 px-3">
                  <div className="font-semibold text-zinc-200 font-sans">
                    {candidate.title || candidate.findingTitle || 'Security Remediation'}
                  </div>
                  <div className="text-[10px] text-zinc-500">{candidate.id.slice(0, 8)}</div>
                </td>
                <td className="py-2.5 px-3 text-zinc-300">{candidate.qubeName || 'Primary Workspace'}</td>
                <td className="py-2.5 px-3 text-zinc-400 truncate max-w-[180px]">{candidate.filePath}</td>
                <td className="py-2.5 px-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      candidate.status === 'APPROVED' || candidate.status === 'PR_CREATED'
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    {candidate.status}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      candidate.verificationStatus === 'PASSED'
                        ? 'bg-emerald-950 text-emerald-400'
                        : candidate.verificationStatus === 'FAILED'
                        ? 'bg-rose-950 text-rose-400'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {candidate.verificationStatus || 'NOT_RUN'}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-zinc-400 text-[10px]">
                  {candidate.patchHash ? candidate.patchHash.slice(0, 10) + '...' : 'N/A'}
                </td>
                <td className="py-2.5 px-3 text-right">
                  <button
                    onClick={() => {
                      handleSelectCandidate(candidate);
                      setActiveTab('workspace');
                    }}
                    className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded text-xs transition-colors cursor-pointer"
                  >
                    Review
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

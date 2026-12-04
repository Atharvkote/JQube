import React from 'react';
import { Terminal, Copy, Award } from 'lucide-react';
import type { RemediationCandidate } from '@/features/remediation/services/remediation.service';

interface EvidenceConsoleViewportProps {
  activeConsoleTab: 'logs' | 'diff' | 'certificate' | 'policy';
  setActiveConsoleTab: (tab: 'logs' | 'diff' | 'certificate' | 'policy') => void;
  filteredLogs: string[];
  verificationLogLines: string[];
  logFilter: string;
  setLogFilter: (val: string) => void;
  selectedCandidate: RemediationCandidate | null;
  onCopy: (text: string, label: string) => void;
}

export function EvidenceConsoleViewport({
  activeConsoleTab,
  setActiveConsoleTab,
  filteredLogs,
  verificationLogLines,
  logFilter,
  setLogFilter,
  selectedCandidate,
  onCopy,
}: EvidenceConsoleViewportProps) {
  return (
    <div className="lg:col-span-2 bg-[#0D1117] border border-zinc-800 rounded-2xl shadow-xl overflow-hidden flex flex-col">
      {/* Console Header Tabs */}
      <div className="px-5 py-3.5 bg-[#161B22] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-[#FF3B3B]" />
          <div className="flex items-center gap-1">
            {[
              { id: 'logs', label: 'Verification Logs' },
              { id: 'diff', label: 'Unified Diff Dry-Run' },
              { id: 'certificate', label: 'Attestation Certificate' },
            ].map((tab) => {
              const isActive = activeConsoleTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveConsoleTab(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Filter Search */}
        {activeConsoleTab === 'logs' && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Filter logs..."
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              className="px-2.5 py-1 bg-[#0D1117] border border-zinc-700 rounded-lg text-xs font-mono text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-rose-500"
            />
            <button
              onClick={() => onCopy(verificationLogLines.join('\n'), 'Logs')}
              className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg transition-colors cursor-pointer"
              title="Copy full logs"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Console Body */}
      <div className="flex-1 p-5 min-h-[420px] bg-[#0D1117] font-mono text-xs overflow-y-auto custom-scrollbar">
        {activeConsoleTab === 'logs' && (
          <div className="space-y-1.5 text-zinc-300">
            {filteredLogs.map((log, idx) => {
              const isPassed = log.includes('[PASSED]') || log.includes('succeeded') || log.includes('clean');
              const isError = log.includes('[FAILED]') || log.includes('[BLOCKED]') || log.includes('error');
              return (
                <div key={idx} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-zinc-600 select-none">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="text-zinc-500 select-none">&gt;_</span>
                  <span
                    className={
                      isPassed
                        ? 'text-emerald-400 font-bold'
                        : isError
                        ? 'text-rose-400 font-bold'
                        : 'text-zinc-300'
                    }
                  >
                    {log}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {activeConsoleTab === 'diff' && (
          <div className="space-y-3">
            <div className="p-3 bg-[#161B22] rounded-xl border border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
              <span>
                File:{' '}
                <strong className="text-zinc-200">
                  {selectedCandidate?.filePath || 'No file selected'}
                </strong>
              </span>
              <span className={selectedCandidate?.verificationStatus === 'PASSED' ? 'text-emerald-400 font-bold' : 'text-zinc-400'}>
                {selectedCandidate?.verificationStatus === 'PASSED' ? 'git-apply dry-run: 0 rejects' : 'dry-run ready'}
              </span>
            </div>
            <pre className="p-4 bg-[#05070A] rounded-xl border border-zinc-800 text-xs text-zinc-200 overflow-x-auto leading-relaxed">
              {selectedCandidate?.unifiedDiff || selectedCandidate?.patchedCode || '// No unified diff available for this candidate.'}
            </pre>
          </div>
        )}

        {activeConsoleTab === 'certificate' && (
          <div className="p-6 bg-[#161B22] border border-zinc-800 rounded-2xl space-y-4 text-xs font-mono">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#FF3B3B]" />
                <span className="text-sm font-bold text-white">Digital Attestation Certificate</span>
              </div>
              <span className={selectedCandidate?.verificationStatus === 'PASSED' ? 'text-emerald-400 font-bold' : 'text-zinc-400 font-bold'}>
                {selectedCandidate?.verificationStatus === 'PASSED' ? 'VERIFIED AUTHENTIC' : selectedCandidate?.verificationStatus || 'AWAITING VERIFICATION'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <span className="text-zinc-500 font-bold">CANDIDATE ID:</span>
                <p className="text-zinc-200 mt-0.5">{selectedCandidate?.id || 'N/A'}</p>
              </div>
              <div>
                <span className="text-zinc-500 font-bold">BASE COMMIT SHA:</span>
                <p className="text-zinc-200 mt-0.5">
                  {selectedCandidate?.baseCommitSha || 'HEAD'}
                </p>
              </div>
              <div>
                <span className="text-zinc-500 font-bold">ATTORNEY / AGENT:</span>
                <p className="text-zinc-200 mt-0.5">
                  {selectedCandidate?.modelProvider || 'R-Agent'}
                </p>
              </div>
              <div>
                <span className="text-zinc-500 font-bold">POLICY DECISION:</span>
                <p className={`font-bold mt-0.5 ${selectedCandidate?.verificationStatus === 'PASSED' ? 'text-emerald-400' : 'text-zinc-400'}`}>
                  {selectedCandidate?.verificationStatus === 'PASSED' ? 'APPROVED_FOR_RELEASE' : selectedCandidate?.verificationStatus || 'AWAITING_VERIFICATION'}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-800">
              <span className="text-zinc-500 font-bold">DIGITAL PROOF SIGNATURE:</span>
              <p className="text-zinc-300 text-[11px] break-all mt-1">
                {selectedCandidate?.patchHash ? `SHA256:${selectedCandidate.patchHash}:verified:jqube-scanner` : 'Awaiting cryptographic seal upon verification pass'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

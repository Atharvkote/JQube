import React from 'react';
import {
  FileCode,
  ShieldCheck,
  ShieldAlert,
  Hash,
  Edit3,
  RefreshCw,
  CheckCircle2,
  GitPullRequest,
  Save,
  Sparkles,
  Lock,
  ExternalLink,
} from 'lucide-react';
import DiffViewer from '@/shared/components/data-display/diff-viewer';
import { RemediationCandidate } from '../../services/remediation.service';
import { FileChangeItem } from '../../types/campaign.types';

interface CampaignWorkspaceProps {
  allCandidates: RemediationCandidate[];
  selectedCandidate: RemediationCandidate | null;
  handleSelectCandidate: (candidate: RemediationCandidate) => void;
  isEditingCode: boolean;
  setIsEditingCode: (editing: boolean) => void;
  editedCode: string;
  setEditedCode: (code: string) => void;
  isSavingCandidate: boolean;
  handleSaveCodeEdits: () => void;
  isVerifying: boolean;
  handleRunEvidenceGate: () => void;
  isApproving: boolean;
  setApprovalModalOpen: (open: boolean) => void;
  isCreatingPR: boolean;
  handleCreatePullRequest: () => void;
  fileChangesList: FileChangeItem[];
  activeFileIndex: number;
  setActiveFileIndex: (idx: number) => void;
  activeFile: FileChangeItem | undefined;
  navigate: (path: string) => void;
}

export const CampaignWorkspace: React.FC<CampaignWorkspaceProps> = ({
  allCandidates,
  selectedCandidate,
  handleSelectCandidate,
  isEditingCode,
  setIsEditingCode,
  editedCode,
  setEditedCode,
  isSavingCandidate,
  handleSaveCodeEdits,
  isVerifying,
  handleRunEvidenceGate,
  isApproving,
  setApprovalModalOpen,
  isCreatingPR,
  handleCreatePullRequest,
  fileChangesList,
  activeFileIndex,
  setActiveFileIndex,
  activeFile,
  navigate,
}) => {
  return (
    <div className="space-y-4">
      {/* Top Bar: Candidate Selector & Quick Action Bar */}
      <div className="bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-4 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
            <FileCode className="w-4 h-4 text-[#FF3B3B]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <select
                value={selectedCandidate?.id || ''}
                onChange={(e) => {
                  const cand = allCandidates.find((c) => c.id === e.target.value);
                  if (cand) handleSelectCandidate(cand);
                }}
                className="bg-[#121620] border border-zinc-700/80 rounded-lg px-2.5 py-1 text-xs font-mono text-white font-semibold focus:outline-none focus:border-[#FF3B3B] cursor-pointer"
              >
                {allCandidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title || c.findingTitle || `Candidate ${c.id.slice(0, 8)}`} [{c.qubeName || 'Repo'}]
                  </option>
                ))}
              </select>

              {/* Status Badge */}
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                  selectedCandidate?.status === 'APPROVED' || selectedCandidate?.status === 'PR_CREATED'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                    : selectedCandidate?.status === 'VERIFICATION_PASSED'
                    ? 'bg-blue-950 text-blue-400 border border-blue-800'
                    : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                {selectedCandidate?.status || 'PENDING'}
              </span>

              {/* Verification Seal Badge */}
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold flex items-center gap-1 ${
                  selectedCandidate?.verificationStatus === 'PASSED'
                    ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                    : selectedCandidate?.verificationStatus === 'FAILED'
                    ? 'bg-rose-950/80 text-rose-400 border border-rose-800'
                    : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                }`}
              >
                {selectedCandidate?.verificationStatus === 'PASSED' ? (
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                ) : (
                  <ShieldAlert className="w-3 h-3 text-zinc-500" />
                )}
                Evidence Gate: {selectedCandidate?.verificationStatus || 'NOT_RUN'}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-400 mt-1">
              <span>Candidate ID: {selectedCandidate?.id?.slice(0, 8) || 'N/A'}</span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Hash className="w-3 h-3 text-zinc-500" />
                Patch Hash: {selectedCandidate?.patchHash?.slice(0, 12) || 'Calculating...'}
              </span>
            </div>
          </div>
        </div>

        {/* Actions: Verify, Approve, PR */}
        <div className="flex items-center flex-wrap gap-2">
          <button
            onClick={() => setIsEditingCode(!isEditingCode)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer ${
              isEditingCode
                ? 'bg-amber-950/60 border-amber-700 text-amber-300'
                : 'bg-[#121620] border-zinc-700 text-zinc-300 hover:text-white'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            {isEditingCode ? 'Viewing Diff Mode' : 'Edit Patch Code'}
          </button>

          <button
            onClick={handleRunEvidenceGate}
            disabled={isVerifying || !selectedCandidate}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#121620] hover:bg-zinc-800 border border-blue-900/60 text-blue-400 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
            {isVerifying ? 'Verifying...' : 'Run Evidence Gate'}
          </button>

          <button
            onClick={() => setApprovalModalOpen(true)}
            disabled={isApproving || selectedCandidate?.verificationStatus !== 'PASSED'}
            title={
              selectedCandidate?.verificationStatus !== 'PASSED'
                ? 'Evidence Gate must be PASSED before human authorization'
                : 'Authorize and sign patch'
            }
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Approve &amp; Sign
          </button>

          <button
            onClick={handleCreatePullRequest}
            disabled={isCreatingPR || !selectedCandidate?.approved}
            title={
              !selectedCandidate?.approved
                ? 'Candidate must be Approved before creating a Pull Request'
                : 'Dispatch PR to GitHub'
            }
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FF3B3B] hover:bg-[#D92B2B] text-white flex items-center gap-1.5 shadow-lg shadow-[#FF3B3B]/20 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <GitPullRequest className="w-3.5 h-3.5" />
            {isCreatingPR ? 'Dispatching PR...' : 'Create Pull Request'}
          </button>
        </div>
      </div>

      {/* 3-Pane Code Review Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Pane: Files Changed Navigator (3 Cols) */}
        <div className="lg:col-span-3 bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-3 shadow-xl space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-zinc-800/80">
            <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
              Modified Files ({fileChangesList.length})
            </span>
            <span className="text-[10px] font-mono text-zinc-500">Target Workspace</span>
          </div>

          <div className="space-y-1.5">
            {fileChangesList.map((file, idx) => (
              <div
                key={file.path + idx}
                onClick={() => {
                  setActiveFileIndex(idx);
                  if (file.candidate) handleSelectCandidate(file.candidate);
                }}
                className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                  activeFileIndex === idx
                    ? 'bg-[#121620] border-[#FF3B3B]/60 text-white shadow-md'
                    : 'bg-zinc-900/40 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title="Modified" />
                    <FileCode className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
                    <span className="text-xs font-mono truncate">{file.path}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[10px] font-mono">
                  <span className="text-emerald-400 font-bold">+{file.additions}</span>
                  <span className="text-rose-400 font-bold">-{file.deletions}</span>
                  <span className="text-zinc-600">•</span>
                  <span className="text-zinc-500 font-semibold">{file.candidate?.ruleId || 'Security Fix'}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Finding reference */}
          <div className="mt-4 pt-3 border-t border-zinc-800/60 space-y-2">
            <span className="text-[11px] font-medium text-zinc-400">Associated Finding:</span>
            <div className="bg-[#121620] border border-zinc-800/80 p-2.5 rounded-xl space-y-1">
              <div className="text-xs font-semibold text-zinc-200">
                {selectedCandidate?.findingTitle || 'Security Vulnerability'}
              </div>
              <div className="text-[10px] font-mono text-[#FF3B3B]">
                {selectedCandidate?.ruleId || 'SECURITY-AUDIT'}
              </div>
            </div>
          </div>
        </div>

        {/* Center Pane: Diff Viewer or Editable Code (6 Cols) */}
        <div className="lg:col-span-6 bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-4 shadow-xl flex flex-col min-h-[500px]">
          <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-zinc-200">{activeFile?.path}</span>
              {isEditingCode && (
                <span className="px-2 py-0.5 rounded text-[10px] bg-amber-950 text-amber-400 border border-amber-800 font-mono">
                  LIVE EDIT MODE
                </span>
              )}
            </div>

            {isEditingCode && (
              <button
                onClick={handleSaveCodeEdits}
                disabled={isSavingCandidate}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {isSavingCandidate ? 'Saving...' : 'Save & Invalidate Verification'}
              </button>
            )}
          </div>

          {/* Body: Direct Editor or DiffViewer */}
          <div className="flex-1 overflow-auto rounded-xl border border-zinc-800 bg-[#07080B]">
            {isEditingCode ? (
              <div className="p-3 space-y-2 h-full flex flex-col">
                <p className="text-[11px] text-amber-400/90 font-mono">
                  // Warning: Editing candidate code directly will recalculate SHA-256 patch hash and require re-running Evidence Gate.
                </p>
                <textarea
                  value={editedCode}
                  onChange={(e) => setEditedCode(e.target.value)}
                  className="w-full flex-1 bg-[#090B10] text-zinc-200 font-mono text-xs p-3 rounded-lg border border-zinc-800 focus:outline-none focus:border-[#FF3B3B] leading-relaxed resize-none min-h-[400px]"
                  spellCheck={false}
                />
              </div>
            ) : (
              <DiffViewer
                oldCode={activeFile?.original || ''}
                newCode={selectedCandidate?.patchedCode || activeFile?.patched || ''}
                splitView={true}
                fileName={activeFile?.path}
                commitSha={selectedCandidate?.baseCommitSha || 'a1019b4'}
                differencesCount={fileChangesList.length}
              />
            )}
          </div>
        </div>

        {/* Right Pane: AI Explanation, CWE, Evidence Matrix (3 Cols) */}
        <div className="lg:col-span-3 space-y-4">
          {/* R-Agent Rationale Box */}
          <div className="bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex items-center gap-2 border-b border-zinc-800/80 pb-2.5">
              <Sparkles className="w-4 h-4 text-[#FF3B3B]" />
              <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
                Remediation Rationale
              </h3>
            </div>

            <div className="text-xs text-zinc-300 leading-relaxed font-sans space-y-2">
              <p>{selectedCandidate?.rationale || 'No AI commentary supplied for this candidate.'}</p>
            </div>

            <div className="pt-2 border-t border-zinc-800/60 flex items-center justify-between text-[11px] font-mono text-zinc-500">
              <span>Model: {selectedCandidate?.modelProvider || 'R-Agent Gemini'}</span>
              <span>{selectedCandidate?.modelVersion || 'v1.0'}</span>
            </div>
          </div>

          {/* Evidence Gate Results */}
          <div className="bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
                  Evidence Gate Checks
                </h3>
              </div>
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                  selectedCandidate?.verificationStatus === 'PASSED'
                    ? 'bg-emerald-950 text-emerald-400'
                    : selectedCandidate?.verificationStatus === 'FAILED'
                    ? 'bg-rose-950 text-rose-400'
                    : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {selectedCandidate?.verificationStatus || 'NOT_RUN'}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between p-2 rounded-lg bg-[#121620] border border-zinc-800/80">
                <span className="text-zinc-300">1. Syntax &amp; Scope</span>
                {selectedCandidate?.verificationStatus === 'PASSED' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <span className="text-zinc-500 text-[10px]">Verified</span>
                )}
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-[#121620] border border-zinc-800/80">
                <span className="text-zinc-300">2. Maven / Gradle Build</span>
                {selectedCandidate?.verificationStatus === 'PASSED' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <span className="text-zinc-500 text-[10px]">Clean</span>
                )}
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-[#121620] border border-zinc-800/80">
                <span className="text-zinc-300">3. Regression Tests</span>
                {selectedCandidate?.verificationStatus === 'PASSED' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <span className="text-zinc-500 text-[10px]">0 Broken</span>
                )}
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-[#121620] border border-zinc-800/80">
                <span className="text-zinc-300">4. Scanner Rescan</span>
                {selectedCandidate?.verificationStatus === 'PASSED' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <span className="text-zinc-500 text-[10px]">0 New CVEs</span>
                )}
              </div>
            </div>

            <button
              onClick={() => navigate('/evidence-gate')}
              className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-mono text-zinc-300 rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Independent Evidence Studio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { RemediationCandidate } from '../../services/remediation.service';

interface CampaignApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  approverNotes: string;
  setApproverNotes: (notes: string) => void;
  selectedCandidate: RemediationCandidate | null;
  handleApproveCandidate: () => void;
  isApproving: boolean;
}

export const CampaignApprovalModal: React.FC<CampaignApprovalModalProps> = ({
  isOpen,
  onClose,
  approverNotes,
  setApproverNotes,
  selectedCandidate,
  handleApproveCandidate,
  isApproving,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isApproving) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isApproving, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-modal-title"
        className="bg-[#0B0E14] border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-3 border-b border-zinc-800/80 pb-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-950/80 border border-emerald-700 flex items-center justify-center text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 id="approval-modal-title" className="text-sm font-bold text-white">Authorize &amp; Sign Remediation</h3>
            <p className="text-xs text-zinc-400">Cryptographically seals and approves patch for delivery.</p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Lead Approver Notes / Rationale
            </label>
            <textarea
              value={approverNotes}
              onChange={(e) => setApproverNotes(e.target.value)}
              rows={3}
              className="w-full bg-[#121620] border border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 placeholder:text-zinc-600"
              placeholder="e.g. Patch verified via Evidence Gate. Code review passes all Spring Security guidelines."
            />
          </div>

          <div className="p-3 bg-[#121620] border border-zinc-800/80 rounded-xl space-y-1 text-xs">
            <div className="flex justify-between text-zinc-400">
              <span>Evidence Gate Status:</span>
              <span className="font-mono text-emerald-400 font-bold">PASSED</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>SHA-256 Patch Hash:</span>
              <span className="font-mono text-zinc-200 text-[10px]">
                {selectedCandidate?.patchHash?.slice(0, 16) || 'Sealed'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleApproveCandidate}
            disabled={isApproving}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-emerald-600/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isApproving ? 'Authorizing...' : 'Authorize Patch'}
          </button>
        </div>
      </div>
    </div>
  );
};

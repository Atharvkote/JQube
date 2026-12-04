import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, X } from 'lucide-react';

interface EvidenceApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  approvalNotes: string;
  setApprovalNotes: (notes: string) => void;
  isApproving: boolean;
  onConfirm: () => void;
}

export function EvidenceApprovalModal({
  isOpen,
  onClose,
  approvalNotes,
  setApprovalNotes,
  isApproving,
  onConfirm,
}: EvidenceApprovalModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-[#0D1117] border border-zinc-800 rounded-2xl p-6 max-w-lg w-full space-y-4 shadow-2xl font-mono text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span>Dual-Control Security Sign-Off</span>
              </div>
              <button onClick={onClose} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-zinc-300 leading-relaxed">
              By approving, you certify that all 4 Evidence Gate verification checks have succeeded, the patch diff is sound, and you authorize opening an automated GitHub Pull Request.
            </p>

            <div>
              <label className="text-zinc-400 font-bold block mb-1">Approval Rationale &amp; Notes:</label>
              <textarea
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
                placeholder="e.g. Verified CSRF remediation against Spring Security requirements. Zero regressions confirmed."
                rows={3}
                className="w-full bg-[#161B22] border border-zinc-700 rounded-xl p-3 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500 font-mono text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <button
                onClick={onClose}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-bold cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={onConfirm}
                disabled={isApproving}
                className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:brightness-110 text-white rounded-xl font-bold transition-all shadow-lg shadow-emerald-500/20 cursor-pointer disabled:opacity-50"
              >
                {isApproving ? 'Authorizing...' : 'Sign & Authorize Patch'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

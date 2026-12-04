import React from 'react';
import { Trash2, X } from 'lucide-react';

interface DeleteQubeModalProps {
  qubeToDelete: any | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteQubeModal({
  qubeToDelete,
  isDeleting,
  onClose,
  onConfirm,
}: DeleteQubeModalProps) {
  if (!qubeToDelete) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#090C15] border border-rose-500/40 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl shadow-rose-950/20 relative">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Trash2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white font-sans">
                Delete Security Qube
              </h3>
              <p className="text-xs text-zinc-400 font-sans">
                This action unlinks the repository target.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-zinc-300 font-sans leading-relaxed">
          Are you sure you want to delete{' '}
          <strong className="text-white font-mono">
            {qubeToDelete.qubeName || qubeToDelete.name || 'this Qube'}
          </strong>
          ? The associated automated DevSecOps pipelines and telemetry for this target will be removed.
        </p>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#121620] hover:bg-zinc-800 text-zinc-300 border border-zinc-700/80 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-5 py-2 bg-gradient-to-r from-rose-600 to-rose-700 hover:brightness-110 text-white font-semibold text-xs rounded-xl transition-all cursor-pointer shadow-lg shadow-rose-900/30 flex items-center gap-2 disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isDeleting ? 'Deleting...' : 'Delete Qube'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

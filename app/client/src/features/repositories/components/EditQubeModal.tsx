import React from 'react';
import { Pencil, X, Save } from 'lucide-react';

interface EditQubeModalProps {
  qubeToEdit: any | null;
  editForm: { qubeName: string; description: string };
  setEditForm: React.Dispatch<React.SetStateAction<{ qubeName: string; description: string }>>;
  isUpdating: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function EditQubeModal({
  qubeToEdit,
  editForm,
  setEditForm,
  isUpdating,
  onClose,
  onSubmit,
}: EditQubeModalProps) {
  if (!qubeToEdit) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0E121A] border border-white/[0.1] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-28 h-28 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF3B3B]/15 border border-[#FF3B3B]/30 flex items-center justify-center text-[#FF3B3B]">
              <Pencil className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white font-sans">
                Edit Qube Configuration
              </h3>
              <p className="text-xs text-zinc-400 font-mono truncate max-w-[240px]">
                {qubeToEdit.fullName || qubeToEdit.name}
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

        {/* Form */}
        <form onSubmit={onSubmit} className="space-y-4 pt-1">
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-bold text-[#A1A1AA] mb-1.5 font-mono">
              Qube Name
            </label>
            <input
              type="text"
              value={editForm.qubeName}
              onChange={(e) => setEditForm({ ...editForm, qubeName: e.target.value })}
              placeholder="my-project"
              className="w-full px-3.5 py-2.5 bg-[#090C12] border border-[#FF3B3B]/25 rounded-xl text-xs text-white
                         placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all font-mono"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-wider font-bold text-[#A1A1AA] mb-1.5 font-mono">
              Description
            </label>
            <textarea
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              placeholder="Brief description of this Security Qube…"
              rows={3}
              className="w-full px-3.5 py-2.5 bg-[#090C12] border border-[#FF3B3B]/25 rounded-xl text-xs text-white
                         placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all resize-none font-mono"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isUpdating}
              className="px-4 py-2 bg-[#121620] hover:bg-zinc-800 text-zinc-300 border border-zinc-700/80 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUpdating}
              className="px-5 py-2 bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-semibold text-xs rounded-xl transition-all cursor-pointer shadow-lg shadow-[#FF3B3B]/30 flex items-center gap-2 disabled:opacity-50"
            >
              {isUpdating ? (
                <div className="w-3.5 h-3.5 border-2 border-t-white border-r-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

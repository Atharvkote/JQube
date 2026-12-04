import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { PackagePlus, X, Lock, GitBranch, ShieldCheck } from 'lucide-react';
import { FaGithub } from 'react-icons/fa';
import { IoIosRocket } from 'react-icons/io';
import type { GithubRepo } from '@/types';

interface ConfigureQubeModalProps {
  repo: GithubRepo;
  onConfirm: (repo: GithubRepo, customName: string) => void;
  onClose: () => void;
  importing: boolean;
}

export function ConfigureQubeModal({ repo, onConfirm, onClose, importing }: ConfigureQubeModalProps) {
  const [qubeName, setQubeName] = useState(repo.name);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [importing, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qubeName.trim()) {
      setError('Please provide a Qube instance name.');
      return;
    }
    onConfirm(repo, qubeName.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={!importing ? onClose : undefined}
        className="absolute inset-0 bg-[#07080B]/85 backdrop-blur-md"
      />

      {/* Modal */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.25 }}
        className="relative w-full max-w-lg"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="configure-qube-title"
          className="bg-[#0E121A] border border-white/[0.12] rounded-xl p-6 shadow-2xl relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-36 h-36 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none" />

          {/* Header */}
          <div className="flex items-start justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B]">
                <PackagePlus className="w-5 h-5" />
              </div>
              <div>
                <h3 id="configure-qube-title" className="text-base font-black text-white">Configure Security Qube</h3>
                <p className="text-[11px] text-[#8E939E]">Review parameters and customize your Qube name</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={importing}
              aria-label="Close configure dialog"
              className="p-1.5 rounded-lg text-[#71717A] hover:text-white hover:bg-white/5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 1. Repository Name (Prefetched & Locked) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-wider font-bold text-[#8E939E] flex items-center gap-1.5">
                  <span>Repository Identifier</span>
                </label>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
                  <Lock className="w-3 h-3 text-zinc-500" /> Locked (Prefetched)
                </span>
              </div>
              <div className="px-3.5 py-2.5 bg-[#090C12] border border-white/[0.08] rounded-xl flex items-center justify-between text-xs text-zinc-200 font-mono">
                <div className="flex items-center gap-2 truncate">
                  <FaGithub className="w-4 h-4 text-[#FF3B3B] shrink-0" />
                  <span className="truncate font-semibold">{repo.full_name}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-white/5 text-zinc-400 shrink-0 font-sans">
                  {repo.visibility}
                </span>
              </div>
            </div>

            {/* 2. Qube Name Input */}
            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-white mb-1.5">
                Qube Name <span className="text-[#FF3B3B]">*</span>
              </label>
              <input
                type="text"
                value={qubeName}
                onChange={(e) => {
                  setQubeName(e.target.value);
                  setError(null);
                }}
                placeholder="Enter Qube Name (e.g. core-auth-service)"
                className="w-full px-3.5 py-2.5 bg-[#090C12] border border-[#FF3B3B]/40 focus:border-[#FF3B3B] rounded-xl text-xs text-white font-mono placeholder-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#FF3B3B] transition-all"
                autoFocus
              />
              <p className="text-[10px] text-zinc-500 mt-1">
                This custom identifier will be displayed on your Qube cards, scanner console, and compliance reports.
              </p>
              {error && (
                <p className="text-xs text-[#FF6666] font-medium mt-1">{error}</p>
              )}
            </div>

            {/* 3. Description (Prefetched & Locked) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-wider font-bold text-[#8E939E]">
                  Repository Description
                </label>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
                  <Lock className="w-3 h-3 text-zinc-500" /> Locked
                </span>
              </div>
              <div className="p-3 bg-[#090C12] scrollbar-hide border border-white/[0.08] rounded-xl text-xs text-zinc-400 leading-relaxed overflow-y-auto">
                {repo.description || <span className="italic text-zinc-600">No description provided in GitHub metadata.</span>}
              </div>
            </div>

            {/* 4. Branch & Engine Configuration (Prefetched & Locked) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-wider font-bold text-[#8E939E]">
                  Environment Configuration
                </label>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
                  <Lock className="w-3 h-3 text-zinc-500" /> Locked
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B] px-2.5 py-1 rounded-lg">
                  <GitBranch className="w-3 h-3" /> Branch: {repo.default_branch || 'main'}
                </span>
                <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 text-zinc-300 px-2.5 py-1 rounded-lg">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" /> SAST + Secrets + SCA Enabled
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={importing}
                className="flex-1 py-2.5 rounded-xl bg-[#0A0D13] border border-white/10 text-[#A1A1AA] hover:text-white hover:border-white/20 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={importing}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-bold text-xs tracking-wider transition-all shadow-md shadow-[#FF3B3B]/25 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <span>Launch Qube Sandbox</span>
                <IoIosRocket className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
}

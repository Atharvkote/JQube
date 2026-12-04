import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Radio,
  ChevronDown,
  ExternalLink,
  GitBranch,
  GitCommit,
  Terminal,
  RefreshCw,
  Play,
  Loader2,
} from 'lucide-react';
import { SiVultr } from 'react-icons/si';
import type { Qube } from '@/types';

interface ScanQubeHeaderProps {
  qubes: Qube[];
  selectedQube: Qube | null;
  setSelectedQube: (q: Qube) => void;
  isQubeDropdownOpen: boolean;
  setIsQubeDropdownOpen: (open: boolean) => void;
  displayCommit: string;
  activeJobId: string | null;
  isScanning: boolean;
  onRefresh: () => void;
  onTriggerScan: () => void;
}

export function ScanQubeHeader({
  qubes,
  selectedQube,
  setSelectedQube,
  isQubeDropdownOpen,
  setIsQubeDropdownOpen,
  displayCommit,
  activeJobId,
  isScanning,
  onRefresh,
  onTriggerScan,
}: ScanQubeHeaderProps) {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-1 border-b border-white/[0.06]">
      <div className="flex items-start sm:items-center gap-3.5">
        <button
          onClick={() => navigate('/repositories')}
          className="p-2 rounded-xl bg-[#121620]/80 border border-white/[0.08] hover:border-[#FF3B3B]/40 hover:bg-[#FF3B3B]/10 text-zinc-400 hover:text-white transition-all shadow-sm shrink-0"
          title="Return to Repositories"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#FF3B3B]/10 text-[#FF3B3B] border border-[#FF3B3B]/25 shadow-[0_0_12px_rgba(255,59,59,0.15)]">
              <Radio className="w-2.5 h-2.5 animate-pulse" />
              SECURITY HUD
            </span>

            {/* Qube Selector Switcher Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsQubeDropdownOpen(!isQubeDropdownOpen)}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#121620] border border-white/[0.1] hover:border-[#FF3B3B]/40 text-xs font-mono font-semibold text-white transition-all shadow-sm cursor-pointer"
              >
                <SiVultr className="w-3.5 h-3.5 text-[#FF3B3B]" />
                <span className="font-bold text-white">
                  {selectedQube ? selectedQube.qubeName : 'Select Qube'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>

              <AnimatePresence>
                {isQubeDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    className="absolute top-full left-0 mt-1.5 w-64 max-h-60 overflow-y-auto rounded-xl bg-[#0D1017] border border-white/[0.12] p-1.5 shadow-2xl z-50 backdrop-blur-xl"
                  >
                    <div className="px-2.5 py-1 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                      Select Target Qube
                    </div>
                    {qubes.map((q) => (
                      <button
                        key={q.id}
                        onClick={() => {
                          setSelectedQube(q);
                          setIsQubeDropdownOpen(false);
                          navigate(`/scan-qube/${q.id}`, { replace: true });
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-mono flex items-center justify-between transition-colors cursor-pointer ${
                          selectedQube?.id === q.id
                            ? 'bg-[#FF3B3B]/15 text-white font-bold border border-[#FF3B3B]/30'
                            : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{q.qubeName}</span>
                        <span className="text-[10px] text-zinc-400 shrink-0 font-normal">
                          {q.visibility}
                        </span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {selectedQube && (
              <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                <span>
                  {selectedQube.repoOwner}/{selectedQube.repoName}
                </span>
                {selectedQube.githubUrl && (
                  <a
                    href={selectedQube.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="View GitHub Repository"
                    className="text-zinc-500 hover:text-white transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* DevSecOps Telemetry Metadata Chips */}
          <div className="flex items-center gap-2 mt-2 flex-wrap font-mono text-xs">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#121620] border border-white/[0.08] text-zinc-300">
              <GitBranch className="w-3.5 h-3.5 text-[#FF3B3B]" />
              <span className="text-zinc-400">Branch:</span>
              <span className="text-white font-semibold">
                {selectedQube?.defaultBranch || 'main'}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#121620] border border-white/[0.08] text-zinc-300">
              <GitCommit className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-zinc-400">Commit:</span>
              <span className="text-white font-semibold">{displayCommit}</span>
            </div>

            {activeJobId && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#121620] border border-white/[0.08] text-zinc-300">
                <Terminal className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-zinc-400">Job:</span>
                <span className="text-white font-semibold">{activeJobId.substring(0, 8)}</span>
              </div>
            )}

            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{isScanning ? 'LIVE SCAN' : 'READY'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-2.5 flex-wrap self-end lg:self-center">
        <button
          onClick={onRefresh}
          className="px-3 py-1.5 rounded-xl text-xs font-mono font-semibold bg-[#121620] text-zinc-300 border border-white/[0.08] hover:border-white/20 hover:text-white transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
          title="Refresh Scan Metadata"
        >
          <RefreshCw className="w-3.5 h-3.5 text-zinc-400" />
          <span>Sync</span>
        </button>

        <button
          onClick={onTriggerScan}
          disabled={isScanning}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 shadow-[0_0_15px_rgba(225,29,46,0.3)] active:scale-95 ${
            isScanning
              ? 'bg-red-950/40 text-red-300 border border-red-500/30 cursor-not-allowed'
              : 'bg-[#E11D2E] text-white border border-red-500/50 hover:bg-[#FF2D2D]'
          }`}
        >
          {isScanning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Scanning...</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Run Scan</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

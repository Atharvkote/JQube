import React from 'react';
import { motion } from 'framer-motion';
import CubeLoader from '@/shared/components/ui/cube';
import { IMPORT_STEPS } from '../../types/createQube.types';

interface QubeProvisioningLoaderProps {
  importedRepoName: string;
  importProgress: number;
  importStepIndex: number;
  terminalLogs: string[];
}

export function QubeProvisioningLoader({
  importedRepoName,
  importProgress,
  importStepIndex,
  terminalLogs,
}: QubeProvisioningLoaderProps) {
  return (
    <motion.div
      key="importing"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex items-center justify-center min-h-[620px] py-8"
    >
      <div className="bg-[#090C12] border border-white/[0.08] p-6 sm:p-8 rounded-xl shadow-2xl relative overflow-hidden text-center max-w-2xl w-full flex flex-col items-center">
        {/* Corner Cyber Brackets */}
        <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#FF3B3B] pointer-events-none" />

        {/* Top Status Pill */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-[#FF3B3B] text-[10px] font-mono font-bold uppercase tracking-wider mb-6 shadow-[0_0_15px_rgba(255,59,59,0.2)]">
          <span className="w-2 h-2 rounded-full bg-[#FF3B3B] animate-ping" />
          <span>PROVISIONING DEVSECOPS SANDBOX</span>
        </div>

        {/* 3D Isometric Cube Container with Orbit Rings */}
        <div className="relative w-44 h-44 my-2 flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border-2 border-red-950/40 border-t-[#FF3B3B] border-b-[#FF3B3B] animate-spin pointer-events-none"
            style={{ animationDuration: '6s' }}
          />
          <div
            className="absolute inset-3 rounded-full border border-dashed border-red-500/30 animate-spin pointer-events-none"
            style={{ animationDuration: '3s', animationDirection: 'reverse' }}
          />
          <div className="scale-75 select-none pointer-events-none">
            <CubeLoader />
          </div>
        </div>

        {/* Title & Target Repo */}
        <h3 className="text-xl font-black text-white tracking-tight mt-4 font-sans">
          Initializing Qube: <span className="text-[#FF3B3B]">{importedRepoName}</span>
        </h3>
        <p className="text-xs text-zinc-400 mt-1 font-mono">
          {IMPORT_STEPS[importStepIndex]?.label} — {IMPORT_STEPS[importStepIndex]?.desc}
        </p>

        {/* Progress Bar & Percentage */}
        <div className="w-full max-w-md mt-6">
          <div className="flex items-center justify-between text-xs font-mono font-bold mb-1.5">
            <span className="text-zinc-400">Sandbox Pipeline Setup</span>
            <span className="text-[#FF3B3B]">{importProgress}%</span>
          </div>
          <div className="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden border border-white/[0.06]">
            <div
              className="h-full bg-gradient-to-r from-red-700 via-[#FF3B3B] to-emerald-400 transition-all duration-300"
              style={{ width: `${importProgress}%` }}
            />
          </div>
        </div>

        {/* Live Terminal Output Box */}
        <div className="w-full max-w-lg mt-6 rounded-lg bg-[#020408] border border-white/[0.08] p-3 text-left font-mono text-[11px] h-28 overflow-hidden flex flex-col justify-end select-none">
          <div className="space-y-1">
            {terminalLogs.slice(-4).map((line, idx) => (
              <div key={idx} className="flex items-center gap-2 text-zinc-300">
                <span className="text-[#FF3B3B] font-bold">&gt;</span>
                <span className="truncate">{line}</span>
              </div>
            ))}
            <div className="flex items-center gap-2 text-[#FF3B3B]">
              <span className="font-bold">&gt;</span>
              <span className="animate-pulse">_</span>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, Play, RefreshCw, GitBranch, Box, Check, Terminal } from 'lucide-react';
import { FaDocker, FaGithub } from 'react-icons/fa';
import { SiVultr, SiWpengine } from 'react-icons/si';
import { Brain } from 'lucide-react';
import type { Qube } from '@/types';

interface QubeSuccessScreenProps {
  createdQube: Qube | null;
  importedRepoName: string;
  onReset: () => void;
}

export function QubeSuccessScreen({
  createdQube,
  importedRepoName,
  onReset,
}: QubeSuccessScreenProps) {
  const navigate = useNavigate();

  const displayName = createdQube?.name || createdQube?.qubeName || importedRepoName;
  const targetBranch = createdQube?.targetBranch || createdQube?.defaultBranch || 'main';
  const repoFullName = createdQube?.fullName || importedRepoName;

  return (
    <motion.div
      key="success"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="flex items-center justify-center min-h-[620px] py-8 text-white relative"
    >
      {/* Background Cyber Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] bg-[#FF3B3B]/[0.04] rounded-full blur-[140px] pointer-events-none -z-10" />

      {/* Main Tactical Card Container */}
      <div className="bg-[#090C12] border border-white/[0.08] p-6 sm:p-8 rounded-xl shadow-2xl relative overflow-hidden text-center max-w-2xl w-full flex flex-col items-center">
        {/* Corner Cyber Brackets */}
        <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
        <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#FF3B3B] pointer-events-none" />

        {/* Top Status Pill */}
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono font-bold uppercase tracking-wider mb-5 shadow-[0_0_15px_rgba(16,185,129,0.18)]"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>SECURITY QUBE ACTIVATED // SANDBOX READY</span>
        </motion.div>

        {/* Tactical Hero Icon with Orbital Pulse Rings */}
        <div className="relative my-2 flex items-center justify-center">
          <div
            className="absolute -inset-4 rounded-full border border-dashed border-red-900/50 animate-spin pointer-events-none"
            style={{ animationDuration: '16s' }}
          />
          <div
            className="absolute -inset-7 rounded-full border border-red-500/20 pointer-events-none animate-spin"
            style={{ animationDuration: '24s', animationDirection: 'reverse' }}
          />

          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 18 }}
            className="relative p-4 rounded-2xl bg-gradient-to-b from-[#180A0A] to-[#0A0404] border border-[#FF3B3B]/40 text-[#FF3B3B] shadow-[0_0_35px_rgba(255,59,59,0.3)] backdrop-blur-sm"
          >
            <ShieldCheck className="w-10 h-10 text-[#FF3B3B]" />
            <div className="absolute -bottom-1 -right-1 p-1 rounded-full bg-emerald-500 text-black shadow-md">
              <Check className="w-3 h-3 stroke-[3]" />
            </div>
          </motion.div>
        </div>

        {/* Main Headline */}
        <motion.h2
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-4 font-sans"
        >
          Security Qube Created
        </motion.h2>

        {/* Monospace Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="text-xs text-zinc-400 mt-1 max-w-lg font-mono leading-relaxed"
        >
          Target repository <span className="text-[#FF3B3B] font-bold">"{displayName}"</span> is provisioned with Docker sandbox isolation and automated scan pipelines.
        </motion.p>

        {/* Repository Telemetry HUD Card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="w-full max-w-lg my-5 rounded-lg bg-[#020408] border border-white/[0.08] p-3 text-left font-mono text-[11px] select-none"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-300">
            <div className="flex items-center gap-2 truncate">
              <FaGithub className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
              <span className="text-zinc-500 text-[10px] uppercase tracking-wider font-semibold">REPO:</span>
              <span className="truncate text-white font-semibold">{repoFullName}</span>
            </div>
            <div className="flex items-center gap-2 truncate">
              <GitBranch className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="text-zinc-500 text-[10px] uppercase tracking-wider font-semibold">BRANCH:</span>
              <span className="text-zinc-200">{targetBranch}</span>
            </div>
            <div className="flex items-center gap-2 truncate">
              <FaDocker className="w-3.5 h-3.5 text-[#FF3B3B] shrink-0" />
              <span className="text-zinc-500 text-[10px] uppercase tracking-wider font-semibold">SANDBOX:</span>
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Isolated
              </span>
            </div>
            <div className="flex items-center gap-2 truncate">
              <Terminal className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="text-zinc-500 text-[10px] uppercase tracking-wider font-semibold">ENGINES:</span>
              <span className="text-zinc-300">Semgrep · Trivy · Gitleaks</span>
            </div>
          </div>
        </motion.div>

        {/* Platform Capability Highlights (Matching QubeWorkspaceCoreCard) */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-lg mb-6 text-left"
        >
          <div className="p-2.5 rounded-lg bg-[#121620] border border-white/[0.06]">
            <div className="flex items-center gap-1.5 mb-0.5">
              <FaDocker className="w-3 h-3 text-[#FF3B3B]" />
              <span className="text-[10px] font-mono font-bold uppercase text-zinc-300">Docker Sandbox</span>
            </div>
            <p className="text-[10px] text-zinc-500 font-mono leading-tight">Zero credential exposure</p>
          </div>

          <div className="p-2.5 rounded-lg bg-[#121620] border border-white/[0.06]">
            <div className="flex items-center gap-1.5 mb-0.5">
              <SiWpengine className="w-3 h-3 text-blue-400" />
              <span className="text-[10px] font-mono font-bold uppercase text-zinc-300">Triple Engines</span>
            </div>
            <p className="text-[10px] text-zinc-500 font-mono leading-tight">SAST, Secrets & SCA</p>
          </div>

          <div className="p-2.5 rounded-lg bg-[#121620] border border-white/[0.06]">
            <div className="flex items-center gap-1.5 mb-0.5">
              <Brain className="w-3 h-3 text-purple-400" />
              <span className="text-[10px] font-mono font-bold uppercase text-zinc-300">Neural AI</span>
            </div>
            <p className="text-[10px] text-zinc-500 font-mono leading-tight">R-Agent AST Remediation</p>
          </div>
        </motion.div>

        {/* Action Controls */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-lg"
        >
          <button
            onClick={() => {
              if (createdQube) {
                navigate(`/scan-qube/${createdQube.id}`, {
                  state: { qube: createdQube, autoStart: true },
                });
              } else {
                navigate('/scan-qube');
              }
            }}
            className="w-full sm:flex-1 py-3 px-5 rounded-lg bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-mono font-bold text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(255,59,59,0.35)] flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Run Scan Now</span>
          </button>

          <button
            onClick={() => navigate('/repositories')}
            className="w-full sm:flex-1 py-3 px-5 rounded-lg bg-[#121620] border border-white/[0.12] hover:bg-[#1A1F2C] hover:border-[#FF3B3B]/40 text-zinc-200 font-mono font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <SiVultr className="w-3.5 h-3.5 text-[#FF3B3B]" />
            <span>View Repositories</span>
          </button>
        </motion.div>

        {/* Return / Reset Action */}
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.45 }}
          onClick={onReset}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white mt-6 transition-colors font-mono cursor-pointer group"
        >
          <RefreshCw className="w-3 h-3 group-hover:rotate-180 transition-transform duration-300 text-zinc-500 group-hover:text-white" />
          <span className="underline underline-offset-4 decoration-zinc-700 group-hover:decoration-white">Import another GitHub repository</span>
        </motion.button>
      </div>
    </motion.div>
  );
}

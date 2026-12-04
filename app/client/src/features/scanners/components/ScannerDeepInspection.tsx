import React from 'react';
import {
  Cpu,
  Server,
  ShieldCheck,
  CheckCircle2,
  Code2,
  ExternalLink,
  Terminal,
} from 'lucide-react';
import { FaDocker } from 'react-icons/fa';
import type { ScannerEngine } from '../types/scanner.types';
import { ReadmeCodeBlock } from './ReadmeCodeBlock';

interface ScannerDeepInspectionProps {
  engine: ScannerEngine;
  copiedKey: string | null;
  onCopyCommand: (cmd: string, key: string) => void;
}

export function ScannerDeepInspection({
  engine,
  copiedKey,
  onCopyCommand,
}: ScannerDeepInspectionProps) {
  return (
    <div className="bg-[#0A0D14]/95 border border-[#FF3B3B]/25 rounded-2xl p-5 shadow-2xl backdrop-blur-xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#121620] border border-[#FF3B3B]/30 flex items-center justify-center text-[#FF3B3B]">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-white font-sans">
                {engine.name} Specification &amp; Environment
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                {engine.status} • {engine.pingMs}ms PING
              </span>
            </div>
            <p className="text-xs text-[#71717A] font-mono mt-0.5">{engine.primaryFunction}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={engine.dockerHubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-[#0C121E] hover:bg-[#141C30] text-white border border-[#2496ED]/30 hover:border-[#2496ED] rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm shadow-[#2496ED]/10"
          >
            <FaDocker className="w-3.5 h-3.5 text-[#2496ED]" />
            <span>Docker Hub Image</span>
            <ExternalLink className="w-3 h-3 text-[#71717A]" />
          </a>

          <a
            href={engine.documentationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-[#121620] hover:bg-white/10 text-white border border-white/10 hover:border-[#FF3B3B] rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#FF3B3B]" />
            <span>Official Engine Docs</span>
          </a>
        </div>
      </div>

      {/* 2-Column Specs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Container Environment & CLI Execution */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-white">
            <Server className="w-4 h-4 text-[#FF3B3B]" />
            <span>Container Runtime Environment</span>
          </div>

          <div className="p-4 rounded-xl bg-[#05070D] border border-white/10 space-y-3 font-mono text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/5 pb-2 gap-1.5">
              <span className="text-[#71717A] shrink-0">Container Image:</span>
              <a
                href={engine.dockerHubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0A0E18] hover:bg-[#121826] border border-white/10 hover:border-[#2496ED]/50 text-white hover:text-[#60A5FA] font-bold transition-all group/hub max-w-full truncate"
                title={`Open ${engine.containerImage} on Docker Hub`}
              >
                <FaDocker className="w-4 h-4 text-[#2496ED] shrink-0" />
                <span className="font-mono text-xs truncate">{engine.containerImage}</span>
                <ExternalLink className="w-3 h-3 text-[#71717A] group-hover/hub:text-white shrink-0" />
              </a>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/5 pb-2 gap-1">
              <span className="text-[#71717A] shrink-0">Execution Architecture:</span>
              <span className="text-zinc-300 text-right">{engine.architecture}</span>
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[#71717A]">Host Daemon Socket:</span>
              <span className="text-[#FF3B3B] font-bold">{engine.socketPath}</span>
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[#71717A]">CPU Quota / Memory Limit:</span>
              <span className="text-emerald-400 font-bold">
                {engine.cpuQuota} • {engine.memoryLimit}
              </span>
            </div>

            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[#71717A]">Execution Timeout:</span>
              <span className="text-amber-400 font-bold">{engine.timeoutSeconds}s max</span>
            </div>

            <div>
              <span className="text-[#71717A] block mb-1.5">Mount Points:</span>
              <div className="space-y-1">
                {engine.mounts.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between bg-[#10141E] px-2.5 py-1.5 rounded-lg border border-white/5 text-[11px] gap-1"
                  >
                    <span className="text-[#A1A1AA] truncate">{m.host}</span>
                    <span className="text-white shrink-0">
                      &rarr; {m.container} ({m.mode})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Execution CLI Command in README Code Block Style */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#71717A] flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px]">
                <Terminal className="w-3.5 h-3.5 text-[#FF3B3B]" />
                Container Invocator Command Template:
              </span>
            </div>

            <ReadmeCodeBlock
              lines={engine.commandLines}
              rawCommand={engine.command}
              copiedKey={copiedKey}
              onCopy={() => onCopyCommand(engine.command, 'cli')}
            />
          </div>
        </div>

        {/* Right Column: Security Coverage & Supported Targets */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Detection Scope &amp; Security Coverage</span>
          </div>

          {/* Security Coverage Checks */}
          <div className="p-4 rounded-xl bg-[#05070D] border border-white/10 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#71717A] mb-2">
              Protected Attack Vectors ({engine.securityCoverage.length}):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {engine.securityCoverage.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 p-2 rounded-lg bg-[#0E121A] border border-white/5 text-xs text-zinc-300"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{item}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Supported Targets */}
          <div className="p-4 rounded-xl bg-[#05070D] border border-white/10 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#71717A] mb-2">
              Supported Languages &amp; Artifact Targets:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {engine.supportedTargets.map((target, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-lg bg-[#121620] border border-white/10 text-xs font-mono text-white flex items-center gap-1.5"
                >
                  <Code2 className="w-3.5 h-3.5 text-[#FF3B3B]" />
                  {target}
                </span>
              ))}
            </div>
          </div>

          {/* Environment Variables */}
          <div className="p-4 rounded-xl bg-[#05070D] border border-white/10 space-y-2 font-mono text-xs">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#71717A]">
              Injected Environment Variables:
            </div>
            <div className="space-y-1">
              {Object.entries(engine.environmentVars).map(([key, val]) => (
                <div
                  key={key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between bg-[#10141E] px-2.5 py-1 rounded border border-white/5 text-[11px] gap-1"
                >
                  <span className="text-[#FF3B3B] font-bold shrink-0">{key}</span>
                  <span className="text-zinc-300 font-mono truncate">{val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { SiVultr, SiWpengine } from 'react-icons/si';
import { FaDocker } from 'react-icons/fa';
import { Brain } from 'lucide-react';

interface QubeWorkspaceCoreCardProps {
  repoStats: { public: number; private: number };
}

export function QubeWorkspaceCoreCard({ repoStats }: QubeWorkspaceCoreCardProps) {
  return (
    <div className="w-full lg:w-[38%] flex flex-col rounded-xl border border-white/[0.08] bg-[#0C0F17] p-5 shadow-xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-40 h-40 bg-[#FF3B3B]/[0.05] rounded-full blur-3xl pointer-events-none" />

      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-white/[0.06]">
        <span className="p-1.5 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/25 text-[#FF3B3B]">
          <SiVultr className="w-4 h-4" />
        </span>
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
            JQube Workspace Core
          </h3>
          <p className="text-[10px] text-zinc-400">Enterprise Security Architecture</p>
        </div>
      </div>

      {/* Quick Metrics */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 rounded-lg bg-[#121620] border border-white/[0.06]">
          <span className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
            Public Repos
          </span>
          <span className="text-2xl font-mono font-black text-white">{repoStats.public}</span>
        </div>
        <div className="p-3 rounded-lg bg-[#121620] border border-white/[0.06]">
          <span className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
            Private Repos
          </span>
          <span className="text-2xl font-mono font-black text-[#FF3B3B]">{repoStats.private}</span>
        </div>
      </div>

      {/* Feature Highlights */}
      <div className="space-y-3 font-sans">
        <div className="p-3.5 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 transition-all duration-300 rounded-lg">
          <div className="flex items-center gap-2 mb-1">
            <FaDocker className="w-4 h-4 text-[#FF3B3B]" />
            <h4 className="text-sm font-mono uppercase tracking-wider font-bold text-white">
              Docker Isolated Sandbox
            </h4>
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Every Qube gets an isolated filesystem container to check out code safely without exposing credentials.
          </p>
        </div>

        <div className="p-3.5 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 transition-all duration-300 rounded-lg">
          <div className="flex items-center gap-2 mb-1">
            <SiWpengine className="w-4 h-4 text-[#FF3B3B]" />
            <h4 className="text-sm font-mono uppercase tracking-wider font-bold text-white">
              Triple Engine Scanners
            </h4>
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Automated parallel execution of Semgrep SAST, Gitleaks secrets detection, and Trivy dependency CVE scanners.
          </p>
        </div>

        <div className="p-3.5 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 transition-all duration-300 rounded-lg">
          <div className="flex items-center gap-2 mb-1">
            <Brain className="w-4 h-4 text-[#FF3B3B]" />
            <h4 className="text-sm font-bold font-mono uppercase tracking-wider text-white">
              Neural AI Remediation
            </h4>
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Detected vulnerabilities are automatically parsed with contextual code snippets and 1-click AI patch generation.
          </p>
        </div>
      </div>
    </div>
  );
}

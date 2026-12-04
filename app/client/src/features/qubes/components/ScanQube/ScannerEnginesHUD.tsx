import React from 'react';
import { SiWpengine } from 'react-icons/si';
import { FaDocker, FaTerminal } from 'react-icons/fa';
import type { ToolStatus } from '../../types/scanQube.types';

interface ScannerEnginesHUDProps {
  toolStatuses: Record<string, ToolStatus>;
}

export function ScannerEnginesHUD({ toolStatuses }: ScannerEnginesHUDProps) {
  return (
    <div className="p-3 rounded-xl bg-[#0F131A] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shadow-md">
      <div className="flex items-center gap-2">
        <span className="text-[14px] font-mono font-bold uppercase tracking-wider text-zinc-400 mr-2 flex items-center gap-1.5">
          <SiWpengine className="w-4 h-4 text-[#FF3B3B]" />
          Engines Active:
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'SEMGREP', name: 'Semgrep SAST', desc: 'Code AST' },
            { id: 'GITLEAKS', name: 'Gitleaks Secrets', desc: 'Entropy' },
            { id: 'TRIVY', name: 'Trivy SCA', desc: 'SBOM/CVE' },
          ].map((tool) => {
            const status = toolStatuses[tool.id] || 'PENDING';
            return (
              <div
                key={tool.id}
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-sm text-xs font-mono font-semibold transition-all bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 duration-300"
              >
                <FaTerminal className="w-3.5 h-3.5 text-red-400" />
                <span className="font-bold">{tool.name}</span>
                <span className="text-[10px] opacity-60">[{status}]</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs font-bold uppercase font-mono text-zinc-400">
        <FaDocker className="w-4 h-4 text-red-400" />
        <span>Docker Isolated Runtime</span>
      </div>
    </div>
  );
}

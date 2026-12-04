import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, ShieldAlert } from 'lucide-react';

interface LiveActivityStreamProps {
  findings: any[];
}

export function LiveActivityStream({ findings }: LiveActivityStreamProps) {
  return (
    <div className="bg-[#121620]/90 border border-white/10 rounded-2xl p-5 shadow-xl backdrop-blur-xl space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-white/10">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white font-mono">
          <Activity className="w-4 h-4 text-emerald-400" />
          <span>Real-Time DevSecOps Stream</span>
        </div>
        <span className="text-[10px] font-mono text-[#71717A]">Continuous Feed</span>
      </div>

      <div className="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar">
        {findings.slice(0, 5).map((f) => (
          <div
            key={f.id}
            className="p-3 bg-[#0A0D13] border border-white/5 rounded-xl hover:border-[#FF3B3B]/30 transition-colors flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-rose-950/40 border border-rose-800 text-rose-400">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white font-sans">{f.title || f.ruleId}</div>
                <div className="text-[10px] font-mono text-[#71717A] mt-0.5">
                  {f.filePath}:{f.lineNumber} • {f.toolName || 'Scanner'}
                </div>
              </div>
            </div>

            <Link
              to={`/remediation`}
              className="px-2.5 py-1 rounded-lg bg-[#FF3B3B]/10 hover:bg-[#FF3B3B] text-[#FF3B3B] hover:text-white border border-[#FF3B3B]/30 text-[10px] font-mono font-bold transition-all"
            >
              Remediate
            </Link>
          </div>
        ))}

        {findings.length === 0 && (
          <div className="py-12 text-center text-xs text-[#71717A]">
            No security alerts detected. Workspaces are clean.
          </div>
        )}
      </div>
    </div>
  );
}

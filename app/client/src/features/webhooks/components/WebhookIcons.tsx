import React from 'react';
import type { GitProvider } from '@/types';
import { RotateCcw } from 'lucide-react';

export function GitHubIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

export function GitLabIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22.65 14.39L12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 5.5 2a.43.43 0 0 1 .4.28l2.25 6.9h7.7l2.25-6.9a.43.43 0 0 1 .4-.28.42.42 0 0 1 .79.14l2.44 7.51 1.22 3.78a.84.84 0 0 1-.3.94z" />
    </svg>
  );
}

export function renderStatusBadge(status: string) {
  const s = status.toUpperCase();
  if (s === 'SCANNED' || s === 'SUCCESS' || s === 'SUCCESSFUL') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shadow-[0_0_10px_rgba(34,197,94,0.15)]">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
        Scanned
      </span>
    );
  }
  if (s === 'SCANNING') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/25">
        <RotateCcw className="w-3 h-3 animate-spin text-amber-400" />
        Scanning...
      </span>
    );
  }
  if (s === 'FAILED' || s === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-red-500/10 text-red-400 border border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.2)]">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
        Failed
      </span>
    );
  }
  if (s === 'PROCESSING') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/10 text-blue-400 border border-blue-500/25">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping" />
        Processing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-yellow-500/10 text-yellow-400 border border-yellow-500/25">
      <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" />
      Pending
    </span>
  );
}

export function renderEventTypeBadge(type: string) {
  const t = type.toLowerCase();
  let style = 'bg-slate-800/80 text-slate-300 border-slate-700/60';
  if (t === 'push') style = 'bg-emerald-950/60 text-emerald-300 border-emerald-800/40';
  else if (t === 'pull_request') style = 'bg-blue-950/60 text-blue-300 border-blue-800/40';
  else if (t === 'merge') style = 'bg-purple-950/60 text-purple-300 border-purple-800/40';
  else if (t === 'release') style = 'bg-amber-950/60 text-amber-300 border-amber-800/40';
  else if (t === 'delete') style = 'bg-red-950/60 text-red-400 border-red-800/50';
  else if (t === 'workflow') style = 'bg-indigo-950/60 text-indigo-300 border-indigo-800/40';

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${style}`}>
      {t}
    </span>
  );
}

export function renderProviderBadge(provider: GitProvider) {
  if (provider === 'github') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold font-mono uppercase bg-[#181D26] text-white border border-[#FF3B3B]/20 shadow-[0_0_12px_rgba(255,45,45,0.08)]">
        <GitHubIcon className="w-3.5 h-3.5 text-[#FF2D2D]" />
        GITHUB
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold font-mono uppercase bg-[#1B1417] text-orange-400 border border-orange-500/25">
      <GitLabIcon className="w-3.5 h-3.5 text-orange-400" />
      GITLAB
    </span>
  );
}

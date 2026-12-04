// JQube — Terminal Log Viewer Component (TSX)
// High-performance dark terminal stdout/stderr viewer with search, copy, autoscroll, and exit code indicators.

import React, { useState } from 'react';
import { Terminal, Copy, Check, Search, Download, ArrowDown } from 'lucide-react';
import { toast } from 'sonner';

interface TerminalViewerProps {
  logs: string[] | string;
  title?: string;
  subtitle?: string;
  exitCode?: number;
  maxHeight?: string;
}

export default function TerminalViewer({
  logs,
  title = 'Execution Logs',
  subtitle,
  exitCode,
  maxHeight = 'max-h-80',
}: TerminalViewerProps) {
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);

  const logLines = Array.isArray(logs)
    ? logs
    : typeof logs === 'string'
    ? logs.split('\n')
    : [];

  const filteredLogs = logLines.filter(
    (l) => !search || l.toLowerCase().includes(search.toLowerCase())
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(logLines.join('\n'));
    setCopied(true);
    toast.success('Logs copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([logLines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/\s+/g, '-')}-logs.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-[#05070A] border border-white/10 rounded-2xl overflow-hidden shadow-2xl flex flex-col font-mono text-xs">
      {/* Terminal Title Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 bg-[#0A0D13] border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
          </div>
          <span className="text-[#A1A1AA] text-[11px] font-bold flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-[#FF3B3B]" />
            {title}
          </span>
          {subtitle && (
            <span className="text-[#52525B] text-[10px] hidden sm:inline">
              ({subtitle})
            </span>
          )}
          {typeof exitCode === 'number' && (
            <span
              className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                exitCode === 0
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
              }`}
            >
              EXIT {exitCode}
            </span>
          )}
        </div>

        {/* Search & Actions */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              placeholder="Search logs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-[#05070A] border border-white/10 rounded-lg pl-6 pr-2 py-1 text-[11px] text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] w-36 sm:w-48"
            />
          </div>

          <button
            onClick={handleCopy}
            className="p-1.5 bg-[#121620] hover:bg-white/10 border border-white/10 rounded-lg text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            title="Copy logs"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            onClick={handleDownload}
            className="p-1.5 bg-[#121620] hover:bg-white/10 border border-white/10 rounded-lg text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
            title="Download logs"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Terminal Output Body */}
      <div
        className={`p-4 overflow-y-auto space-y-1 text-emerald-400/90 leading-relaxed ${maxHeight}`}
      >
        {filteredLogs.length === 0 ? (
          <div className="text-[#52525B] text-center py-6">
            // No log output matches query
          </div>
        ) : (
          filteredLogs.map((line, idx) => (
            <div key={idx} className="flex items-start gap-2 break-all hover:bg-white/5 py-0.5 px-1 rounded">
              <span className="text-[#FF3B3B] select-none shrink-0">&gt;_</span>
              <span className="text-white/90">{line}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

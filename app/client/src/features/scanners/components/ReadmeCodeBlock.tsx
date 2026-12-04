import React from 'react';
import { Terminal, Copy, Check } from 'lucide-react';
import type { CommandLine } from '../types/scanner.types';

interface ReadmeCodeBlockProps {
  lines: CommandLine[];
  rawCommand: string;
  copiedKey: string | null;
  onCopy: () => void;
}

export function ReadmeCodeBlock({
  lines,
  copiedKey,
  onCopy,
}: ReadmeCodeBlockProps) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#07090E] overflow-hidden shadow-2xl font-mono text-xs">
      {/* 1. Terminal / README Header Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#0C1018] border-b border-white/10 select-none">
        <div className="flex items-center gap-3">
          {/* macOS / GitHub Style Traffic Light Dots */}
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] border border-[#E0443E]/50 inline-block shadow-sm" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] border border-[#DEA123]/50 inline-block shadow-sm" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] border border-[#1AAB29]/50 inline-block shadow-sm" />
          </div>

          <div className="flex items-center gap-2 text-[11px] text-zinc-300">
            <Terminal className="w-3.5 h-3.5 text-[#FF3B3B]" />
            <span className="font-bold text-white tracking-wide">docker-run.sh</span>
            <span className="px-1.5 py-0.2 rounded bg-white/5 border border-white/10 text-[9px] text-zinc-400 font-bold uppercase">
              bash
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#141926] hover:bg-[#1C2336] active:scale-95 border border-white/10 hover:border-[#FF3B3B]/40 text-xs font-mono text-zinc-200 hover:text-white transition-all cursor-pointer shadow-sm"
          title="Copy exact command to clipboard"
        >
          {copiedKey === 'cli' ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400 font-bold">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
              <span>Copy Command</span>
            </>
          )}
        </button>
      </div>

      {/* 2. Formatted Bash Command Body with Syntax Coloring & Line Numbers */}
      <div className="p-4 overflow-x-auto text-[11px] sm:text-xs leading-relaxed">
        <div className="table w-full border-collapse">
          {lines.map((line, idx) => (
            <div key={idx} className="table-row group hover:bg-white/[0.02] transition-colors">
              {/* Line Number */}
              <div className="table-cell pr-4 text-right text-zinc-600 select-none font-mono text-[10px] w-6 align-top pt-0.5">
                {idx + 1}
              </div>

              {/* Code Content */}
              <div className="table-cell pl-1 text-zinc-300 font-mono whitespace-pre">
                {line.prompt && (
                  <span className="text-cyan-500/80 font-bold select-none mr-2">
                    {line.prompt}
                  </span>
                )}
                {line.tokens.map((token, tIdx) => (
                  <span
                    key={tIdx}
                    className={`${token.color} ${token.isBold ? 'font-bold' : ''}`}
                  >
                    {token.text}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import {
  X,
  Check,
  CheckCircle2,
  FolderGit2,
  ShieldAlert,
  Bot,
  RotateCw,
  Eye,
} from 'lucide-react';
import DiffViewer from '@/shared/components/data-display/diff-viewer';
import { StudioFile, StudioFinding, isVerificationRejected } from '../../types/remediation.types';
import { renderVSCodeSyntaxLine, getSevBadge } from '../../utils/codeLanguageMapper';

interface CodeEditorProps {
  activeFile: StudioFile | null;
  activeFinding: StudioFinding | null;
  viewMode: 'editor' | 'diff';
  setViewMode: (mode: 'editor' | 'diff') => void;
  diffType: 'split' | 'unified';
  setDiffType: (type: 'split' | 'unified') => void;
  editorCodeMode: 'original' | 'patched';
  setEditorCodeMode: (mode: 'original' | 'patched') => void;
  openFileTabs: string[];
  files: StudioFile[];
  activeFilePath: string | null;
  setActiveFilePath: (path: string) => void;
  handleCloseFile: (path: string, e: React.MouseEvent) => void;
  handleFixCurrentFinding: () => void;
  remediatingFindingId: string | null;
  isRemediatingAll: boolean;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  activeFile,
  activeFinding,
  viewMode,
  setViewMode,
  diffType,
  setDiffType,
  editorCodeMode,
  setEditorCodeMode,
  openFileTabs,
  files,
  activeFilePath,
  setActiveFilePath,
  handleCloseFile,
  handleFixCurrentFinding,
  remediatingFindingId,
  isRemediatingAll,
}) => {
  const currentCodeContent = activeFile
    ? editorCodeMode === 'patched' && activeFile.isPatched
      ? activeFile.patchedCode
      : activeFile.originalCode
    : '';
  const codeLines = currentCodeContent.split('\n');

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#080B12] overflow-hidden">
      {/* VS Code Style File Tabs Bar */}
      <div className="h-9 bg-[#05070D] border-b border-zinc-800 flex items-center px-2 gap-1 overflow-x-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden shrink-0">
        {openFileTabs.map((path) => {
          const fileObj = files.find((f) => f.path === path) || { name: path };
          const isActive = activeFilePath === path;
          return (
            <div
              key={path}
              onClick={() => setActiveFilePath(path)}
              className={`group flex items-center gap-2 px-3 py-1 rounded-t-md text-xs font-mono transition-all cursor-pointer select-none border-t border-x ${
                isActive
                  ? 'bg-[#080B12] text-white border-zinc-700 border-b-2 border-b-sky-400'
                  : 'bg-transparent text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-white/5'
              }`}
            >
              <span className="truncate max-w-[150px]">{fileObj.name}</span>
              <button
                onClick={(e) => handleCloseFile(path, e)}
                className="p-0.5 rounded hover:bg-white/10 text-zinc-500 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {!activeFile ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-400">
          <div className="w-12 h-12 rounded-xl bg-[#0F1420] border border-zinc-800 flex items-center justify-center text-zinc-500 mb-3 shadow-xl">
            <FolderGit2 className="w-6 h-6 text-zinc-400" />
          </div>
          <h3 className="text-sm font-bold text-white font-sans mb-1">
            No files selected
          </h3>
          <p className="text-xs text-zinc-400 font-sans max-w-md mb-4 leading-relaxed">
            Select a file from the explorer on the left to inspect source code and synthesize AST remediation patches.
          </p>
        </div>
      ) : (
        <>
          {/* VS Code Breadcrumb & Context Header */}
          <div className="px-4 py-2 bg-[#06080F] border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="min-w-0 flex-1 flex items-center gap-2 text-xs font-mono">
              <span className="text-zinc-500">{activeFile.directory} /</span>
              <span className="text-white font-bold">{activeFile.name}</span>

              {activeFile.isPatched ? (
                isVerificationRejected(activeFile.verificationStatus) ? (
                  <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30 flex items-center gap-1 shrink-0">
                    <ShieldAlert className="w-2.5 h-2.5 text-rose-400" />
                    <span>Evidence Gate Rejected</span>
                  </span>
                ) : (
                  <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 shrink-0">
                    <Check className="w-2.5 h-2.5" />
                    <span>Evidence Gate Verified</span>
                  </span>
                )
              ) : activeFile.findings.length > 0 ? (
                <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-950/40 text-rose-300 border border-rose-800/50 shrink-0">
                  {activeFile.findings.length} Vulnerability Detected
                </span>
              ) : (
                <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  <span>Clean &amp; Secure</span>
                </span>
              )}
            </div>

            {/* Editor Action Toggles */}
            <div className="flex items-center gap-2 shrink-0">
              {viewMode === 'editor' && activeFile.isPatched && (
                <div className="flex items-center bg-[#10141F] p-0.5 rounded-lg border border-zinc-800 text-xs">
                  <button
                    onClick={() => setEditorCodeMode('original')}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                      editorCodeMode === 'original'
                        ? 'bg-[#1A2234] text-white font-semibold shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Original
                  </button>
                  <button
                    onClick={() => setEditorCodeMode('patched')}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                      editorCodeMode === 'patched'
                        ? 'bg-emerald-950/60 text-emerald-300 font-semibold border border-emerald-500/30 shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Patched
                  </button>
                </div>
              )}

              {viewMode === 'diff' ? (
                <div className="flex items-center gap-1 bg-[#10141F] p-0.5 rounded-lg border border-zinc-800 text-xs">
                  <button
                    onClick={() => setDiffType('split')}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                      diffType === 'split' ? 'bg-[#1A2234] text-white font-semibold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Side-by-Side
                  </button>
                  <button
                    onClick={() => setDiffType('unified')}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                      diffType === 'unified' ? 'bg-[#1A2234] text-white font-semibold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Unified
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setViewMode('diff')}
                  className="px-2.5 py-1 bg-[#10141F] hover:bg-[#161D2C] border border-zinc-700 text-xs font-mono text-zinc-300 hover:text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Eye className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Inspect Diff</span>
                </button>
              )}
            </div>
          </div>

          {/* Evidence Gate Rejected Banner */}
          {activeFile.isPatched && isVerificationRejected(activeFile.verificationStatus) && (
            <div className="px-4 py-2 bg-rose-950/40 border-b border-rose-500/30 flex items-center justify-between text-xs text-rose-300 font-mono shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="truncate">
                  Evidence Gate rejected this candidate patch ({activeFile.verificationStatus || 'FAILED'}). Independent scanner / build verification failed.
                </span>
              </div>
              <span className="px-2 py-0.5 rounded bg-rose-900/50 border border-rose-500/40 text-[10px] font-bold text-rose-200 shrink-0 ml-2">
                DELIVERY BLOCKED
              </span>
            </div>
          )}

          {/* Main Content Area: Diff View OR Full Real VS Code Editor */}
          <div className="flex-1 min-h-0 overflow-hidden relative flex flex-col">
            {viewMode === 'diff' ? (
              <div className="h-full flex flex-col p-3 overflow-y-auto overscroll-contain">
                <DiffViewer
                  oldCode={activeFile.originalCode}
                  newCode={activeFile.isPatched ? activeFile.patchedCode : activeFile.originalCode}
                  splitView={diffType === 'split'}
                  fileName={activeFile.name}
                  commitSha="HEAD"
                  differencesCount={activeFile.findings.length}
                />
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                {/* Finding Info Banner Above Code */}
                {activeFinding && (
                  <div className="m-3 mb-0 p-3.5 rounded-xl bg-[#0B0E17] border border-zinc-800 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-6 h-6 rounded-lg bg-rose-950/40 border border-rose-800/60 flex items-center justify-center text-rose-400 shrink-0 mt-0.5">
                        <ShieldAlert className="w-3.5 h-3.5" />
                      </div>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase border ${getSevBadge(activeFinding.severity)}`}>
                            {activeFinding.severity}
                          </span>
                          <h4 className="text-xs font-semibold text-zinc-100 font-sans truncate">
                            {activeFinding.title}
                          </h4>
                        </div>
                        <p className="text-[11px] text-zinc-400 font-sans line-clamp-2">
                          {activeFinding.description}
                        </p>
                        <div className="text-[10px] font-mono text-zinc-500">
                          Line {activeFinding.line} • Rule: <span className="text-zinc-300 font-semibold">{activeFinding.ruleId}</span>
                        </div>
                      </div>
                    </div>

                    {/* Auto-Fix with R-Agent Button */}
                    <div className="shrink-0 flex items-center">
                      <button
                        onClick={handleFixCurrentFinding}
                        disabled={remediatingFindingId === activeFinding.id || isRemediatingAll}
                        className="px-4 py-2 bg-[#121622] hover:bg-[#181F2E] border border-zinc-700 hover:border-zinc-500 active:scale-95 text-white font-sans font-semibold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                        title="Generate verified AST patch for this finding"
                      >
                        {remediatingFindingId === activeFinding.id ? (
                          <>
                            <RotateCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                            <span>Synthesizing Patch...</span>
                          </>
                        ) : (
                          <>
                            <Bot className="w-3.5 h-3.5 text-rose-400" />
                            <span>Auto-Fix with R-Agent</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* VS Code Editor Canvas with Line Numbers, Syntax Tokens, and Minimap */}
                <div className="flex-1 min-h-0 flex overflow-hidden m-3 mt-2 rounded-xl bg-[#04060A] border border-zinc-800/90 shadow-2xl">
                  {/* Line Numbers Gutter */}
                  <div className="w-12 bg-[#05070D] border-r border-zinc-800/80 py-3 flex flex-col select-none shrink-0 font-mono text-xs text-zinc-600 text-right pr-2.5">
                    {codeLines.map((_, idx) => {
                      const lineNum = idx + 1;
                      const isVulnerable = activeFinding && Math.abs(activeFinding.line - lineNum) <= 0;
                      return (
                        <div key={idx} className="h-5 flex items-center justify-end gap-1">
                          {isVulnerable && (
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                          )}
                          <span className={isVulnerable ? 'text-rose-400 font-bold' : ''}>
                            {lineNum}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Code Content Stream */}
                  <div className="flex-1 overflow-auto p-3 font-mono text-xs leading-5 custom-scrollbar">
                    {codeLines.map((line, idx) => {
                      const lineNum = idx + 1;
                      const isVulnerable = activeFinding && Math.abs(activeFinding.line - lineNum) <= 0;
                      return (
                        <div
                          key={idx}
                          className={`h-5 flex items-center px-2 rounded-sm ${
                            isVulnerable
                              ? 'bg-rose-950/25 border-l-2 border-rose-500 text-zinc-100'
                              : 'hover:bg-white/[0.02]'
                          }`}
                        >
                          <div className="whitespace-pre flex-1">
                            {renderVSCodeSyntaxLine(line, activeFile.language)}
                          </div>
                          {isVulnerable && (
                            <span className="ml-3 px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-rose-950/60 text-rose-300 border border-rose-800/60 shrink-0 select-none">
                              VULN: {activeFinding.ruleId}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Minimap Rail (VS Code Aesthetic) */}
                  <div className="w-12 bg-[#030508] border-l border-zinc-800/80 py-3 px-1.5 hidden lg:flex flex-col select-none shrink-0 opacity-60">
                    {codeLines.map((line, idx) => {
                      const lineNum = idx + 1;
                      const isVulnerable = activeFinding && Math.abs(activeFinding.line - lineNum) <= 0;
                      return (
                        <div
                          key={idx}
                          className={`h-1 my-0.5 rounded-full ${
                            isVulnerable
                              ? 'bg-rose-500 w-full'
                              : line.trim()
                              ? 'bg-zinc-700/50 w-3/4'
                              : 'w-1/4 bg-zinc-800/40'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* VS Code Editor Status Bar */}
          <div className="h-6 bg-[#05070D] border-t border-zinc-800 px-3 flex items-center justify-between text-[11px] font-mono text-zinc-500 shrink-0 select-none">
            <div className="flex items-center gap-3">
              <span>Ln {activeFinding?.line || 14}, Col 1</span>
              <span>Spaces: 2</span>
              <span>UTF-8</span>
              <span className="uppercase">{activeFile.language}</span>
            </div>
            <div className="flex items-center gap-3">
              {activeFile.isPatched && (
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  <span>AST Patch Ready</span>
                </span>
              )}
              <span>R-Agent Copilot: Online</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

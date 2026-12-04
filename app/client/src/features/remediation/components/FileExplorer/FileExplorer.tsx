// JQube — Remediation Studio File Explorer (TSX)

import React from 'react';
import { Folder, Search, ChevronDown } from 'lucide-react';
import type { FileTreeNode, StudioFile } from '../../types/remediation.types';
import { getFileIcon as defaultGetFileIcon } from '../../utils/codeLanguageMapper';
import FileTreeNodeItem from './FileTreeNodeItem';

interface FileExplorerProps {
  showExplorer?: boolean;
  files: StudioFile[];
  fileTree: FileTreeNode[];
  explorerSearch: string;
  setExplorerSearch: (val: string) => void;
  activeQubeName?: string;
  activeQube?: any;
  expandedFolders: Record<string, boolean>;
  setExpandedFolders: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  toggleFolder?: (path: string) => void;
  activeFilePath: string | null;
  handleOpenFile: (path: string, findingId?: string) => void;
  getFileIcon?: (lang: string, name: string) => React.ReactNode;
  totalFindingsCount?: number;
  patchedFilesCount?: number;
}

export function FileExplorer({
  showExplorer = true,
  files,
  fileTree,
  explorerSearch,
  setExplorerSearch,
  activeQubeName,
  activeQube,
  expandedFolders,
  setExpandedFolders,
  toggleFolder,
  activeFilePath,
  handleOpenFile,
  getFileIcon,
}: FileExplorerProps) {
  if (!showExplorer) return null;
  const renderIcon = getFileIcon || defaultGetFileIcon;
  return (
    <div className="w-68 lg:w-76 bg-[#06080F] border-r border-zinc-800 flex flex-col shrink-0 transition-all">
      {/* Explorer Header */}
      <div className="p-3 border-b border-zinc-800 space-y-2">
        <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-400">
          <span className="flex items-center gap-1.5">
            <Folder className="w-3.5 h-3.5 text-zinc-400" />
            <span>Codebase Explorer</span>
          </span>
          <span className="text-[10px] font-mono text-zinc-500">
            {files.length} files
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder="Filter files or rules..."
            value={explorerSearch}
            onChange={(e) => setExplorerSearch(e.target.value)}
            className="w-full pl-8 pr-2.5 py-1.5 bg-[#090C14] border border-zinc-800 rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-600 font-mono"
          />
        </div>
      </div>

      {/* Hierarchical Workspace Tree */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden p-2.5 space-y-2">
        {/* Workspace Root Node */}
        <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-zinc-300 select-none border-b border-zinc-850 pb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <span className="truncate uppercase tracking-wider text-[11px] font-bold text-zinc-300">
              {activeQubeName || 'Workspace'}
            </span>
          </div>
          <button
            onClick={() => {
              const allFolderPaths: string[] = [];
              const collect = (nodes: FileTreeNode[]) => {
                nodes.forEach((n) => {
                  if (n.isFolder) {
                    allFolderPaths.push(n.path);
                    collect(n.children);
                  }
                });
              };
              collect(fileTree);
              const allOpen = allFolderPaths.every((p) => expandedFolders[p] ?? true);
              const next: Record<string, boolean> = {};
              allFolderPaths.forEach((p) => {
                next[p] = !allOpen;
              });
              setExpandedFolders(next);
            }}
            className="p-1 text-zinc-500 hover:text-white rounded hover:bg-white/5 cursor-pointer"
            title="Toggle all folders"
          >
            <Folder className="w-3 h-3" />
          </button>
        </div>

        {/* Hierarchical Codebase Tree */}
        {fileTree.length === 0 ? (
          <div className="py-8 px-3 text-center text-xs text-zinc-500 font-sans">
            <p className="font-medium text-zinc-400">No remediation files</p>
            <p className="text-[10px] text-zinc-500 mt-1">Run a security scan or launch a remediation campaign to generate verifiable patches.</p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {fileTree.map((node) => (
              <FileTreeNodeItem
                key={node.path}
                node={node}
                depth={0}
                expandedFolders={expandedFolders}
                toggleFolder={(path: string) =>
                  setExpandedFolders((prev) => ({
                    ...prev,
                    [path]: !(prev[path] ?? true),
                  }))
                }
                activeFilePath={activeFilePath}
                handleOpenFile={handleOpenFile}
                getFileIcon={renderIcon}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default FileExplorer;


// JQube — Recursive File Tree Node Item (TSX)

import React from 'react';
import { ChevronDown, ChevronRight, Folder, FolderOpen, Check } from 'lucide-react';
import type { FileTreeNode } from '../../types/remediation.types';
import { hasVulnerableDescendant, hasPatchedDescendant } from '../../utils/fileTreeBuilder';

interface FileTreeNodeItemProps {
  node: FileTreeNode;
  depth: number;
  expandedFolders: Record<string, boolean>;
  toggleFolder: (path: string) => void;
  activeFilePath: string | null;
  handleOpenFile: (path: string, findingId?: string) => void;
  getFileIcon: (lang: string, name: string) => React.ReactNode;
}

export function FileTreeNodeItem({
  node,
  depth,
  expandedFolders,
  toggleFolder,
  activeFilePath,
  handleOpenFile,
  getFileIcon,
}: FileTreeNodeItemProps) {
  if (node.isFolder) {
    const isExpanded = expandedFolders[node.path] ?? true;
    const hasVuln = hasVulnerableDescendant(node);
    const hasPatched = hasPatchedDescendant(node);

    return (
      <div className="space-y-0.5">
        <div
          onClick={() => toggleFolder(node.path)}
          className="group flex items-center justify-between px-2 py-1 text-xs rounded-md hover:bg-white/[0.04] cursor-pointer select-none font-mono transition-colors"
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            )}
            {isExpanded ? (
              <FolderOpen
                className={`w-3.5 h-3.5 shrink-0 ${hasVuln
                  ? 'text-rose-400'
                  : hasPatched
                    ? 'text-emerald-400'
                    : 'text-zinc-400'
                  }`}
              />
            ) : (
              <Folder
                className={`w-3.5 h-3.5 shrink-0 ${hasVuln
                  ? 'text-rose-400'
                  : hasPatched
                    ? 'text-emerald-400'
                    : 'text-zinc-400'
                  }`}
              />
            )}
            <span
              className={`truncate ${hasVuln
                ? 'text-zinc-200 font-medium'
                : 'text-zinc-400 group-hover:text-zinc-200'
                }`}
            >
              {node.name}
            </span>
          </div>

          {/* Indicator dot */}
          {hasVuln && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 mr-1"
              title="Contains active vulnerabilities"
            />
          )}
          {hasPatched && !hasVuln && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 mr-1"
              title="Contains patched files"
            />
          )}
        </div>

        {isExpanded &&
          node.children.map((child) => (
            <FileTreeNodeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              activeFilePath={activeFilePath}
              handleOpenFile={handleOpenFile}
              getFileIcon={getFileIcon}
            />
          ))}
      </div>
    );
  }

  // File Item
  const file = node.file;
  if (!file) return null;

  const isActive = activeFilePath === file.path;
  const isVulnerable = file.findings.length > 0 && !file.isPatched;
  const isPatched = file.isPatched;

  return (
    <div
      onClick={() => handleOpenFile(file.path, file.findings[0]?.id)}
      className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${isActive
        ? 'bg-[#121622] text-white border border-zinc-700 shadow-sm'
        : 'hover:bg-white/[0.04]'
        }`}
      style={{ paddingLeft: `${depth * 12 + 10}px` }}
    >
      <div className="flex items-center gap-2 min-w-0">
        {getFileIcon(file.language, file.name)}
        <span
          className={`truncate font-mono text-[11px] ${isVulnerable
            ? 'text-zinc-200 font-medium'
            : isPatched
              ? 'text-emerald-400 font-medium'
              : 'text-zinc-400 group-hover:text-zinc-200'
            }`}
        >
          {file.name}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isVulnerable && (
          <span
            className="text-[10px] font-mono font-bold text-rose-400 px-1.5 py-0.2 rounded bg-rose-950/40 border border-rose-800/50"
            title={`${file.findings.length} security finding(s)`}
          >
            {file.findings.length}
          </span>
        )}
        {isPatched && (
          <span
            className="px-1.5 py-0.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-[9px] font-mono font-bold text-emerald-400 flex items-center gap-1 shrink-0"
            title="Remediated with verified AST patch"
          >
            <Check className="w-2.5 h-2.5 stroke-[3]" />
            <span>PATCHED</span>
          </span>
        )}
      </div>
    </div>
  );
}

export default FileTreeNodeItem;


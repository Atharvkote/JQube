// JQube — Hierarchical File Tree Builder & Tree Node Traversal (TS)

import type { StudioFile, FileTreeNode } from '../types/remediation.types';

export function hasVulnerableDescendant(node: FileTreeNode): boolean {
  if (!node.isFolder) {
    return Boolean(node.file && node.file.findings.length > 0 && !node.file.isPatched);
  }
  return node.children.some(hasVulnerableDescendant);
}

export function hasPatchedDescendant(node: FileTreeNode): boolean {
  if (!node.isFolder) {
    return Boolean(node.file && node.file.isPatched);
  }
  return node.children.some(hasPatchedDescendant);
}

export function buildFileTree(files: StudioFile[]): FileTreeNode[] {
  const rootNodes: FileTreeNode[] = [];
  const map: Record<string, FileTreeNode> = {};

  files.forEach((file) => {
    const parts = file.path.split('/');
    let currentPath = '';

    parts.forEach((part, index) => {
      const isLast = index === parts.length - 1;
      const prevPath = currentPath;
      currentPath = currentPath ? `${currentPath}/${part}` : part;

      if (!map[currentPath]) {
        const node: FileTreeNode = {
          name: part,
          path: currentPath,
          isFolder: !isLast,
          file: isLast ? file : undefined,
          children: [],
        };
        map[currentPath] = node;

        if (prevPath && map[prevPath]) {
          map[prevPath].children.push(node);
        } else {
          rootNodes.push(node);
        }
      } else if (isLast) {
        map[currentPath].file = file;
      }
    });
  });

  const sortNodes = (nodes: FileTreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((n) => sortNodes(n.children));
  };
  sortNodes(rootNodes);

  return rootNodes;
}

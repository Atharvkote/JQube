// JQube — Remediation Campaign Types (TS)

import { RemediationCandidate } from '../services/remediation.service';

export interface GroupedFindingItem {
  id: string;
  title: string;
  severity: string;
  toolName?: string;
  ruleId?: string;
  filePath: string;
  lineNumber?: number;
  qubeId: string;
  qubeName?: string;
  scanJobId?: string;
}

export interface ScopeSummary {
  totalFindings: number;
  uniqueFiles: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  estimatedTokens: number;
}

export interface FileChangeItem {
  path: string;
  status: 'modified';
  additions: number;
  deletions: number;
  original: string;
  patched: string;
  candidate: RemediationCandidate | null;
}

// JQube — Remediation Studio Domain Types (TS)

export interface StudioFinding {
  id: string;
  title: string;
  ruleId: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  line: number;
  description: string;
  cve?: string;
  cwe?: string;
  cvss?: number;
  recommendation: string;
  fixedVersion?: string;
  installedVersion?: string;
}

export interface StudioFile {
  path: string;
  name: string;
  directory: string;
  language: string;
  originalCode: string;
  patchedCode: string;
  findings: StudioFinding[];
  isPatched?: boolean;
  candidateId?: string;
  verificationStatus?: 'PASSED' | 'FAILED' | 'BLOCKED' | 'NOT_RUN' | 'PENDING' | 'VERIFICATION_PASSED' | 'VERIFICATION_FAILED' | 'APPROVED' | 'PATCH_READY' | 'REJECTED' | string;
  verificationDetails?: string;
}

export function isVerificationRejected(status?: string): boolean {
  if (!status) return false;
  const s = status.toUpperCase();
  return s === 'FAILED' || s === 'VERIFICATION_FAILED' || s === 'BLOCKED' || s === 'REJECTED';
}

export function isVerificationPassed(status?: string): boolean {
  if (!status) return false;
  const s = status.toUpperCase();
  return s === 'PASSED' || s === 'VERIFICATION_PASSED' || s === 'APPROVED' || s === 'PATCH_READY';
}

export interface FileTreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  file?: StudioFile;
  children: FileTreeNode[];
}

export interface ChatAuditMessage {
  id?: string;
  role: 'agent' | 'user' | 'action';
  text: string;
  time: string;
  actionRequired?: boolean;
  actionType?: 'command' | 'analyze' | 'edit' | 'engine' | 'verify';
  exitCode?: number;
  filePath?: string;
  lineRange?: string;
  diffStats?: { add: number; del: number };
}


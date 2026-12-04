import React from 'react';
import { Server, GitBranch, Code2, Key, ShieldCheck } from 'lucide-react';

export type ScanStage =
  | 'QUEUED'
  | 'INITIALIZING'
  | 'PREPARING_WORKSPACE'
  | 'SEMGREP_SCAN'
  | 'GITLEAKS_SCAN'
  | 'TRIVY_SCAN'
  | 'COMPLETED'
  | 'FAILED';

export type ToolStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'TIMED_OUT';

export interface FindingItem {
  id?: string;
  scanner: string;
  ruleId: string;
  title: string;
  description: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  filePath: string;
  lineStart?: number;
  lineEnd?: number;
  cve?: string;
}

export interface PipelineStep {
  id: ScanStage;
  label: string;
  sublabel: string;
  engine: string;
  icon: React.ElementType;
}

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
  total: number;
}

export const PIPELINE_STAGES: PipelineStep[] = [
  {
    id: 'INITIALIZING',
    label: 'Pipeline Bootstrap',
    sublabel: 'Agent container orchestration & auth',
    engine: 'DOCKER / CORE',
    icon: Server,
  },
  {
    id: 'PREPARING_WORKSPACE',
    label: 'Workspace Checkout',
    sublabel: 'Git head tree & sparse commit clone',
    engine: 'GIT V2.4',
    icon: GitBranch,
  },
  {
    id: 'SEMGREP_SCAN',
    label: 'Semgrep SAST Analysis',
    sublabel: 'AST pattern matching & taint flow analysis',
    engine: 'SEMGREP OSS',
    icon: Code2,
  },
  {
    id: 'GITLEAKS_SCAN',
    label: 'Gitleaks Secrets Scan',
    sublabel: 'Entropy evaluation & secret token detection',
    engine: 'GITLEAKS V8',
    icon: Key,
  },
  {
    id: 'TRIVY_SCAN',
    label: 'Trivy SCA & Misconfig',
    sublabel: 'SBOM dependency vulnerability & CVE database',
    engine: 'TRIVY AQUA',
    icon: ShieldCheck,
  },
];

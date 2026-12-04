export interface ServiceHealthStatus {
  name: string;
  role: string;
  port: string;
  status: 'UP' | 'DOWN' | 'DEGRADED' | 'CONNECTING';
  latencyMs: number;
}

export interface StreamErrors {
  qubes?: string;
  scans?: string;
  findings?: string;
  candidates?: string;
  prs?: string;
}

export interface DashboardMetrics {
  totalFindings: number;
  critical: number;
  high: number;
  openBacklog: number;
  resolved: number;
  activeScans: number;
  verifiedCandidates: number;
  failedVerifications: number;
  approvedCandidates: number;
  totalPRs: number;
}

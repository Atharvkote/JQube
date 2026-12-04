export interface CommandToken {
  text: string;
  color: string;
  isBold?: boolean;
}

export interface CommandLine {
  prompt?: string;
  tokens: CommandToken[];
}

export interface ScannerEngine {
  id: string;
  name: string;
  shortName: string;
  category: 'SAST' | 'SECRET' | 'SCA' | 'RUNTIME';
  status: 'UP' | 'DOWN' | 'DEGRADED';
  version: string;
  containerImage: string;
  dockerHubUrl: string;
  dockerHubTagUrl?: string;
  description: string;
  primaryFunction: string;
  architecture: string;
  socketPath: string;
  mounts: Array<{ host: string; container: string; mode: 'ro' | 'rw' }>;
  command: string;
  commandLines: CommandLine[];
  cpuQuota: string;
  memoryLimit: string;
  timeoutSeconds: number;
  supportedTargets: string[];
  securityCoverage: string[];
  rulesCount: string;
  averageLatency: string;
  lastHealthCheck: string;
  pingMs: number;
  environmentVars: Record<string, string>;
  documentationUrl: string;
}

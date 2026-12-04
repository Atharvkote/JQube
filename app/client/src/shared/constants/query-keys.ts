// JQube — Standardized Query Key Factory (TS)
// Establishes consistent, type-safe query keys across all feature modules.

export const queryKeys = {
  qubes: {
    all: ['qubes'] as const,
    list: () => [...queryKeys.qubes.all, 'list'] as const,
    detail: (id: string) => [...queryKeys.qubes.all, 'detail', id] as const,
    findings: (id: string) => [...queryKeys.qubes.all, 'findings', id] as const,
    reposWithQubes: () => [...queryKeys.qubes.all, 'with-repos'] as const,
  },
  scans: {
    all: ['scans'] as const,
    list: () => [...queryKeys.scans.all, 'list'] as const,
    byQube: (qubeId: string) => [...queryKeys.scans.all, 'by-qube', qubeId] as const,
    detail: (id: string) => [...queryKeys.scans.all, 'detail', id] as const,
    logs: (id: string) => [...queryKeys.scans.all, 'logs', id] as const,
  },
  vulnerabilities: {
    all: ['vulnerabilities'] as const,
    list: () => [...queryKeys.vulnerabilities.all, 'list'] as const,
    detail: (id: string) => [...queryKeys.vulnerabilities.all, 'detail', id] as const,
  },
  remediation: {
    all: ['remediation'] as const,
    history: () => [...queryKeys.remediation.all, 'history'] as const,
    candidates: (qubeId?: string) => [...queryKeys.remediation.all, 'candidates', qubeId || 'all'] as const,
    pullRequests: () => [...queryKeys.remediation.all, 'pull-requests'] as const,
    reports: (scanId: string) => [...queryKeys.remediation.all, 'report', scanId] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    telemetry: () => [...queryKeys.dashboard.all, 'telemetry'] as const,
  },
  github: {
    all: ['github'] as const,
    profile: () => [...queryKeys.github.all, 'profile'] as const,
    repos: () => [...queryKeys.github.all, 'repos'] as const,
  },
} as const;

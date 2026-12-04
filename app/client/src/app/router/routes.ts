// JQube — Centralized Application Route Definitions (TS)

export const ROUTES = {
  // Public / Auth routes
  AUTH: '/auth',
  VERIFY_EMAIL: '/auth/verify-email',
  CONNECT_GITHUB: '/connect-github',

  // Core Platform features
  DASHBOARD: '/',
  PIPELINES: '/pipelines',
  CREATE_PIPELINE: '/pipelines/create',
  PIPELINE_RUNS: '/pipelines/:pipelineId/runs',
  PIPELINE_DETAILS: '/pipelines/:jobId',
  EVIDENCE_GATE: '/evidence-gate',
  AI_WORKFLOWS: '/ai-workflows',
  REPOSITORIES: '/repositories',
  MANAGE_QUBE: '/manage-qube',
  CREATE_QUBE: '/create-qube',
  SCAN_QUBE: '/scan-qube/:id',
  VULNERABILITIES: '/vulnerabilities',
  VULNERABILITY_DETAILS: '/vulnerabilities/:id',
  REMEDIATION: '/remediation',
  REMEDIATION_STUDIO: '/remediation-studio/:qubeId',
  REMEDIATION_CAMPAIGNS: '/remediation/campaigns',
  REMEDIATION_HISTORY: '/remediation-history',
  PULL_REQUESTS: '/pull-requests',
  SCAN_HISTORY: '/scan-history',
  SCANNERS: '/scanners',
  SCANNER_OPERATIONS: '/scans',
  REPORTS: '/reports',
  NOTIFICATIONS: '/notifications',
  SETTINGS: '/settings',
  PROFILE: '/profile',
  GIT_INTEGRATION: '/git-integration',
  WEBHOOK_LOGS: '/webhook-logs',
  ERROR: '/error',
} as const;

export default ROUTES;

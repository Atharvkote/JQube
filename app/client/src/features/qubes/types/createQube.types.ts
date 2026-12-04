export type CreateQubeStep = 'select' | 'importing' | 'success';

export interface ImportStepDef {
  label: string;
  desc: string;
}

export const IMPORT_STEPS: ImportStepDef[] = [
  { label: 'GitHub Verification', desc: 'Validating OAuth access & repository tree permissions' },
  { label: 'Sandbox Allocation', desc: 'Provisioning isolated DevSecOps Docker container runtime' },
  { label: 'Webhook Registration', desc: 'Binding automated push & pull-request security triggers' },
  { label: 'Scanner Engines Binding', desc: 'Mounting Semgrep SAST, Gitleaks Secrets & Trivy SCA' },
  { label: 'Finalizing Handshake', desc: 'Activating automated AI remediation & vulnerability matrix' },
];

export function formatRelativeDate(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

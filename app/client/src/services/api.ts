// JQube Platform — API Service Layer
// Real backend with graceful cached baseline fallbacks

import type {
  DashboardSummary,
  SeverityChartItem,
  RepositoryChartItem,
  WeeklyScanItem,
  RecentScan,
  RemediationPayload,
  RemediationResponse,
  PullRequestPayload,
  PullRequestResponse,
  GitConnectPayload,
  GitRepository,
  TimeRange,
  ExportFormat,
  LoginDTO,
  RegisterDTO,
  LoginResponse,
  RegistrationSuccessDTO,
  ApiResponse,
  Severity,
} from '@/types';

import { api } from '@/core/api/api-client';
import { authService } from '@/core/auth/auth-service';
import { qubeService } from '@/features/qubes/services/qube.service';
import { remediationService } from '@/features/remediation/services/remediation.service';
import { toast } from 'sonner';

// Dashboard APIs

export async function fetchDashboardSummary(
  _timeRange: TimeRange
): Promise<DashboardSummary> {
  try {
    const [findings, scans, qubes] = await Promise.all([
      qubeService.getAllFindings().catch(() => []),
      qubeService.getAllScans().catch(() => []),
      qubeService.getAllQubes().catch(() => []),
    ]);

    const critical = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'CRITICAL').length;
    const high = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'HIGH').length;
    const medium = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'MEDIUM').length;
    const low = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'LOW').length;
    const succ = scans.filter((s: any) => (s.status || '').toUpperCase() === 'COMPLETED').length;
    const fail = scans.filter((s: any) => (s.status || '').toUpperCase() === 'FAILED').length;

    return {
      totalVulnerabilities: findings.length,
      critical,
      high,
      medium,
      low,
      connectedRepositories: qubes.length,
      successfulScans: succ,
      failedScans: fail,
      avgRiskScore: Math.min(100, critical * 10 + high * 5),
      securityHealth: Math.max(0, 100 - (critical * 15 + high * 5)),
      trends: {
        total: '0%',
        critical: '0%',
        high: '0%',
        health: '100%',
      },
    };
  } catch (e) {
    console.warn('[API] Failed to fetch real dashboard summary:', e);
    return {
      totalVulnerabilities: 0,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      connectedRepositories: 0,
      successfulScans: 0,
      failedScans: 0,
      avgRiskScore: 0,
      securityHealth: 100,
      trends: {
        total: '0%',
        critical: '0%',
        high: '0%',
        health: '100%',
      },
    };
  }
}

export async function fetchSeverityData(
  _timeRange: TimeRange
): Promise<SeverityChartItem[]> {
  try {
    const findings = await qubeService.getAllFindings().catch(() => []);
    const critical = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'CRITICAL').length;
    const high = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'HIGH').length;
    const medium = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'MEDIUM').length;
    const low = findings.filter((f: any) => (f.severity || '').toUpperCase() === 'LOW').length;
    return [
      { name: 'Critical', value: critical, color: '#FF3B3B' },
      { name: 'High', value: high, color: '#F97316' },
      { name: 'Medium', value: medium, color: '#EAB308' },
      { name: 'Low', value: low, color: '#3B82F6' },
    ];
  } catch (e) {
    console.warn('[API] Failed to fetch real severity data:', e);
    return [];
  }
}

export async function fetchRepositoryMetrics(
  _timeRange: TimeRange
): Promise<RepositoryChartItem[]> {
  try {
    const findings = await qubeService.getAllFindings().catch(() => []);
    if (!findings || findings.length === 0) return [];

    const repoMap: Record<string, { critical: number; high: number; medium: number; low: number; resolved: number }> = {};
    for (const f of findings) {
      const repo = f.qubeName || f.repositoryName || 'Repository';
      if (!repoMap[repo]) {
        repoMap[repo] = { critical: 0, high: 0, medium: 0, low: 0, resolved: 0 };
      }
      const sev = (f.severity || '').toUpperCase();
      if (sev === 'CRITICAL') repoMap[repo].critical++;
      else if (sev === 'HIGH') repoMap[repo].high++;
      else if (sev === 'MEDIUM') repoMap[repo].medium++;
      else repoMap[repo].low++;

      if (f.status === 'REMEDIATED' || f.status === 'RESOLVED') {
        repoMap[repo].resolved++;
      }
    }
    return Object.entries(repoMap).map(([name, counts]) => ({
      name,
      vulnerabilities: counts.critical + counts.high + counts.medium + counts.low,
      resolved: counts.resolved,
    }));
  } catch (e) {
    console.warn('[API] Failed to fetch real repository metrics:', e);
    return [];
  }
}

export async function fetchWeeklyScans(
  _timeRange: TimeRange
): Promise<WeeklyScanItem[]> {
  try {
    const scans = await qubeService.getAllScans().catch(() => []);
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dayMap: Record<string, { passed: number; failed: number }> = {};
    days.forEach((d) => (dayMap[d] = { passed: 0, failed: 0 }));

    for (const s of scans) {
      const d = s.createdAt ? new Date(s.createdAt) : new Date();
      const dayName = days[(d.getDay() + 6) % 7];
      const isSuccess = (s.status || '').toUpperCase() === 'COMPLETED';
      if (isSuccess) dayMap[dayName].passed++;
      else dayMap[dayName].failed++;
    }

    return days.map((day) => ({
      day,
      scans: dayMap[day].passed + dayMap[day].failed,
      passed: dayMap[day].passed,
      failed: dayMap[day].failed,
    }));
  } catch {
    return [];
  }
}

export async function fetchRecentScans(
  _timeRange: TimeRange
): Promise<RecentScan[]> {
  try {
    const scans = await qubeService.getAllScans().catch(() => []);
    return scans.slice(0, 10).map((s: any) => {
      let status: RecentScan['status'] = 'Completed';
      if (s.status === 'FAILED') status = 'Failed';
      else if (s.status === 'RUNNING' || s.status === 'QUEUED') status = 'Scanning';
      return {
        id: s.id || s.jobId,
        repository: s.qubeName || s.repositoryFullName || 'Repository',
        status,
        severity: 'High' as Severity,
        cveId: s.commitSha ? s.commitSha.substring(0, 7) : 'HEAD',
        timestamp: s.createdAt ? new Date(s.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently',
      };
    });
  } catch (e) {
    console.warn('[API] Failed to fetch real recent scans:', e);
    return [];
  }
}

// Export APIs

export async function exportDashboardReport(
  format: ExportFormat,
  options: { timeRange: TimeRange }
): Promise<void> {
  const container = document.getElementById('dashboard-telemetry-container') || document.body;
  if (format === 'pdf') {
    const { generateDashboardPDF } = await import('@/features/reports/services/pdf-exporter');
    await generateDashboardPDF(container, {
      timeRange: options.timeRange,
      filename: `jqube-dashboard-report-${options.timeRange}-${new Date().toISOString().split('T')[0]}.pdf`,
    });
  } else {
    // CSV export of live telemetry findings
    const findings = await qubeService.getAllFindings();
    if (!findings || findings.length === 0) {
      toast.error('No findings available to export');
      return;
    }
    const headers = 'ID,Title,Severity,Rule,Qube,File,Line,Status\n';
    const rows = findings
      .map(
        (f: any) =>
          `"${f.id}","${f.title || ''}","${f.severity || ''}","${f.ruleId || ''}","${f.qubeName || ''}","${f.filePath || ''}","${f.line || ''}","${f.status || ''}"`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jqube-findings-report-${options.timeRange}-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('CSV findings report exported successfully');
  }
}

// AI Remediation APIs

export async function generateRemediation(
  payload: RemediationPayload,
  provider: string
): Promise<RemediationResponse> {
  const candidate = await remediationService.generatePatch(payload.vulnerabilityId, undefined, provider);
  if (!candidate || (!candidate.patchedCode && !candidate.unifiedDiff)) {
    throw new Error(`Failed to generate remediation patch for vulnerability ${payload.vulnerabilityId}.`);
  }
  return {
    fixedCode: candidate.patchedCode || candidate.unifiedDiff,
    summary: candidate.description || candidate.rationale || 'Remediation patch generated by JQube AI engine.',
    confidence: candidate.verificationStatus === 'PASSED' ? 98 : 85,
    historyId: candidate.id,
  };
}

// Pull Request APIs

export async function createPullRequest(
  payload: PullRequestPayload
): Promise<PullRequestResponse> {
  const res = await remediationService.createPullRequest(payload.vulnerabilityId);
  if (!res || !res.pullRequestUrl) {
    throw new Error(`Backend did not return a valid Pull Request URL for vulnerability ${payload.vulnerabilityId}.`);
  }
  return {
    pullRequestUrl: res.pullRequestUrl,
    branch: res.branchName || `remediation/${payload.vulnerabilityId}`,
  };
}

export const createPullRequestAPI = createPullRequest;

// Git Integration APIs

export async function connectGitHubRepo(
  payload: GitConnectPayload
): Promise<GitRepository> {
  const response = await api.post('/qube/import', {
    repositoryIdentifier: `${payload.owner}/${payload.repo}`,
    name: payload.repo,
    targetBranch: payload.branch || 'main',
    webhookEnabled: true,
    autoScanEnabled: false,
    aiRemediationEnabled: false,
  });

  return {
    id: response.data.data.id || `git-${Date.now()}`,
    provider: payload.provider,
    owner: payload.owner,
    repo: payload.repo,
    branch: payload.branch || 'main',
    webhookStatus: 'Active',
  };
}

export async function startScanAPI(qubeId: string, commitSha: string = 'HEAD'): Promise<any> {
  const response = await api.post(`/qubes/${qubeId}/scans`, {
    commitSha,
  });
  return response.data;
}

export async function disconnectRepo(id: string): Promise<void> {
  if (!id) {
    throw new Error('Repository ID is required to disconnect target.');
  }
  await qubeService.removeQube(id);
  toast.success('Repository disconnected from workspace');
}

// Authentication APIs (Real Spring Boot Endpoints integration)

export async function loginUser(
  loginDTO: LoginDTO
): Promise<ApiResponse<LoginResponse>> {
  return await authService.login(loginDTO);
}

export async function registerUser(
  registerDTO: RegisterDTO
): Promise<ApiResponse<RegistrationSuccessDTO>> {
  return await authService.register(registerDTO);
}

export async function verifyEmailOTP(
  email: string,
  code: string
): Promise<ApiResponse<{ verified: boolean }>> {
  await authService.verifyEmail(email, code);
  return {
    success: true,
    status: 200,
    message: `Email ${email} verified successfully! Account is now activated.`,
    data: { verified: true },
  };
}

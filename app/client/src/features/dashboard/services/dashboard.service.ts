// JQube — Dashboard & Telemetry Feature Service Layer

import type {
  DashboardSummary,
  SeverityChartItem,
  RepositoryChartItem,
  WeeklyScanItem,
  RecentScan,
  TimeRange,
  Severity,
} from '@/types';
import { qubeService } from '@/features/qubes/services/qube.service';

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
    console.warn('[DashboardService] Failed to fetch real dashboard summary:', e);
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
    console.warn('[DashboardService] Failed to fetch real severity data:', e);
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
    console.warn('[DashboardService] Failed to fetch real repository metrics:', e);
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
    console.warn('[DashboardService] Failed to fetch real recent scans:', e);
    return [];
  }
}

export const dashboardService = {
  fetchDashboardSummary,
  fetchSeverityData,
  fetchRepositoryMetrics,
  fetchWeeklyScans,
  fetchRecentScans,
};

export default dashboardService;

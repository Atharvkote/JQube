import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  Workflow,
  Bot,
  Lock,
  CheckCircle2,
  GitPullRequest,
} from 'lucide-react';
import MetricStatCard from '@/shared/components/data-display/metric-stat-card';
import type { DashboardMetrics, StreamErrors } from '../types/dashboard.types';

interface DashboardMetricsGridProps {
  metrics: DashboardMetrics;
  streamErrors: StreamErrors;
  scansCount: number;
  candidatesCount: number;
}

export function DashboardMetricsGrid({
  metrics,
  streamErrors,
  scansCount,
  candidatesCount,
}: DashboardMetricsGridProps) {
  const navigate = useNavigate();

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      <MetricStatCard
        icon={ShieldAlert}
        title="Open Backlog"
        value={streamErrors.findings ? 'Unavailable' : metrics.openBacklog}
        subtitle={streamErrors.findings ? 'Failed to query telemetry' : `${metrics.totalFindings} total findings`}
        badge={streamErrors.findings ? 'Stream Error' : metrics.critical > 0 ? `${metrics.critical} Critical` : undefined}
        badgeColor="red"
        onClick={() => navigate('/vulnerabilities')}
      />
      <MetricStatCard
        icon={Workflow}
        title="Active Pipelines"
        value={streamErrors.scans ? 'Unavailable' : metrics.activeScans}
        subtitle={streamErrors.scans ? 'Pipeline service offline' : `${scansCount} total runs`}
        badge={streamErrors.scans ? 'Offline' : 'Live Runs'}
        badgeColor={streamErrors.scans ? 'red' : 'blue'}
        onClick={() => navigate('/pipelines')}
      />
      <MetricStatCard
        icon={Bot}
        title="AI Candidates"
        value={streamErrors.candidates ? 'Unavailable' : candidatesCount}
        subtitle={streamErrors.candidates ? 'R-Agent offline' : 'R-Agent synthesized'}
        badge={streamErrors.candidates ? 'Offline' : 'Synthesized'}
        badgeColor={streamErrors.candidates ? 'red' : 'amber'}
        onClick={() => navigate('/remediation')}
      />
      <MetricStatCard
        icon={Lock}
        title="Verified Gate"
        value={streamErrors.candidates ? 'Unavailable' : metrics.verifiedCandidates}
        subtitle={streamErrors.candidates ? 'Evidence telemetry offline' : 'Cryptographically sealed'}
        badge={streamErrors.candidates ? 'Offline' : 'Evidence Gate'}
        badgeColor={streamErrors.candidates ? 'red' : 'emerald'}
        onClick={() => navigate('/evidence-gate')}
      />
      <MetricStatCard
        icon={CheckCircle2}
        title="Lead Approved"
        value={streamErrors.candidates ? 'Unavailable' : metrics.approvedCandidates}
        subtitle={streamErrors.candidates ? 'Policy telemetry offline' : 'Authorized for delivery'}
        badge={streamErrors.candidates ? 'Offline' : 'Policy Gate'}
        badgeColor={streamErrors.candidates ? 'red' : 'emerald'}
        onClick={() => navigate('/remediation/candidates')}
      />
      <MetricStatCard
        icon={GitPullRequest}
        title="Delivered PRs"
        value={streamErrors.prs ? 'Unavailable' : metrics.totalPRs}
        subtitle={streamErrors.prs ? 'GitHub sync offline' : 'Verified & Dispatched'}
        badge={streamErrors.prs ? 'Offline' : 'Pull Requests'}
        badgeColor={streamErrors.prs ? 'red' : 'blue'}
        onClick={() => navigate('/pull-requests')}
      />
    </div>
  );
}

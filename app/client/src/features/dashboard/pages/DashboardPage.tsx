// JQube — DevSecOps Pipeline Command Center (TSX)
// Composition page: Real-time telemetry, service topology, metrics, and gate actions.

import React from 'react';
import { Link } from 'react-router-dom';
import { Workflow, RefreshCw, Play, AlertCircle } from 'lucide-react';
import PageHeader from '@/shared/components/data-display/page-header';
import { useDashboard } from '../hooks/useDashboard';
import { PlatformHealthBar } from '../components/PlatformHealthBar';
import { DashboardMetricsGrid } from '../components/DashboardMetricsGrid';
import { ActivePipelinesTable } from '../components/ActivePipelinesTable';
import { LiveActivityStream } from '../components/LiveActivityStream';
import { PendingActionGates } from '../components/PendingActionGates';

export default function Dashboard() {
  const {
    scans,
    findings,
    candidates,
    isRefreshing,
    streamErrors,
    platformServices,
    metrics,
    pendingApprovals,
    failedVerificationItems,
    handleRefresh,
  } = useDashboard();

  return (
    <div className="space-y-6 pb-12 selection:bg-[#FF3B3B] selection:text-white">
      {/* 1. Standardized Header */}
      <PageHeader
        icon={Workflow}
        badge="DEVSECOPS COMMAND CENTER"
        badgeVariant="red"
        title="JQube DevSecOps Pipeline Orchestration"
        subtitle="Real-time multi-engine scan telemetry, multi-agent AI remediation, cryptographic Evidence Gate verification, and automated GitHub PR delivery."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="px-3.5 py-2 bg-[#121620] hover:bg-white/10 border border-[#FF3B3B]/25 rounded-xl text-xs font-mono font-bold text-white transition-all flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FF3B3B] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh Telemetry'}</span>
            </button>
            <Link
              to="/pipelines"
              className="px-4 py-2 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:brightness-110 text-white rounded-xl text-xs font-bold uppercase tracking-wider font-mono transition-all flex items-center gap-2 shadow-lg shadow-[#FF3B3B]/25 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Open Pipeline Center</span>
            </Link>
          </div>
        }
      />

      {/* Degraded Telemetry Alert Banner */}
      {Object.keys(streamErrors).length > 0 && (
        <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-center justify-between text-xs text-rose-300 font-mono">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              Telemetry Degradation: {Object.values(streamErrors).join(' • ')}. Unavailable streams are flagged below.
            </span>
          </div>
          <button
            onClick={handleRefresh}
            className="px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 rounded-lg text-[11px] font-bold cursor-pointer transition-colors"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* 2. SECTION 1 — PLATFORM HEALTH TOPOLOGY BAR */}
      <PlatformHealthBar services={platformServices} />

      {/* 3. SECTION 2 — SECURITY TELEMETRY METRICS */}
      <DashboardMetricsGrid
        metrics={metrics}
        streamErrors={streamErrors}
        scansCount={scans.length}
        candidatesCount={candidates.length}
      />

      {/* 4. SECTION 3 — ACTIVE PIPELINE RUNS TABLE */}
      <ActivePipelinesTable scans={scans} />

      {/* 5. SPLIT SECTIONS: SECTION 4 (PIPELINE ACTIVITY) & SECTION 5 (PENDING ACTIONS) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LiveActivityStream findings={findings} />
        <PendingActionGates
          pendingApprovals={pendingApprovals}
          failedVerificationItems={failedVerificationItems}
        />
      </div>
    </div>
  );
}

// JQube — Vulnerabilities & Findings Explorer (TSX)
// Clean-slate rebuild connecting real findings from Semgrep, Gitleaks, and Trivy with 1-click R-Agent remediation triggers.

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  Filter,
  RotateCw,
  Bot,
  ExternalLink,
  ChevronRight,
  FileCode,
  Layers,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import PageHeader from '@/shared/components/data-display/page-header';
import MetricStatCard from '@/shared/components/data-display/metric-stat-card';
import RepoSelectionTable, { ActiveRepoBanner } from '@/features/repositories/components/repo-selection-table';
import { isFindingForQube } from '@/features/qubes/services/qube.service';
import { useRawFindingsQuery, useQubesQuery } from '@/hooks/queries';
import { toast } from 'sonner';

export default function VulnerabilitiesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlSeverity = searchParams.get('severity') || 'ALL';
  const urlQubeId = searchParams.get('qubeId') || '';

  const {
    data: findings = [],
    isLoading: findingsLoading,
    refetch: refetchFindings,
  } = useRawFindingsQuery();

  const {
    data: qubes = [],
    isLoading: qubesLoading,
    refetch: refetchQubes,
  } = useQubesQuery();

  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState(urlSeverity);
  const [qubeFilter, setQubeFilter] = useState(urlQubeId);
  const [toolFilter, setToolFilter] = useState('ALL');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isLoading = findingsLoading || qubesLoading;

  const loadData = async () => {
    setIsRefreshing(true);
    await Promise.allSettled([refetchFindings(), refetchQubes()]);
    setIsRefreshing(false);
  };

  useEffect(() => {
    setQubeFilter(urlQubeId);
  }, [urlQubeId]);

  const activeQube = useMemo(() => {
    return (
      qubes.find((q) => q.id === qubeFilter) || {
        id: qubeFilter,
        qubeName: 'Selected Repository',
        defaultBranch: 'main',
      }
    );
  }, [qubes, qubeFilter]);

  const filteredFindings = useMemo(() => {
    return findings.filter((f) => {
      const q = search.toLowerCase();
      const matchSearch =
        !search ||
        (f.title || '').toLowerCase().includes(q) ||
        (f.ruleId || '').toLowerCase().includes(q) ||
        (f.filePath || '').toLowerCase().includes(q) ||
        (f.cve || '').toLowerCase().includes(q);

      const matchSeverity =
        severityFilter === 'ALL' ||
        (f.severity || '').toUpperCase() === severityFilter.toUpperCase();

      const matchQube = !qubeFilter || isFindingForQube(f, activeQube);

      const tool = (f.toolName || f.scanner || '').toUpperCase();
      const matchTool =
        toolFilter === 'ALL' || tool.includes(toolFilter.toUpperCase());

      return matchSearch && matchSeverity && matchQube && matchTool;
    });
  }, [findings, search, severityFilter, qubeFilter, toolFilter, activeQube]);

  const stats = useMemo(() => {
    const scopeFindings = qubeFilter
      ? findings.filter((f) => isFindingForQube(f, activeQube))
      : findings;
    const total = scopeFindings.length;
    const critical = scopeFindings.filter((f) => (f.severity || '').toUpperCase() === 'CRITICAL').length;
    const high = scopeFindings.filter((f) => (f.severity || '').toUpperCase() === 'HIGH').length;
    const medium = scopeFindings.filter((f) => (f.severity || '').toUpperCase() === 'MEDIUM').length;
    return { total, critical, high, medium };
  }, [findings, qubeFilter, activeQube]);

  if (!qubeFilter) {
    return (
      <RepoSelectionTable
        pageTitle="Select a Repository to Inspect Security Findings"
        pageSubtitle="Choose a registered codebase to audit AST static analysis, secret leaks, and dependency CVEs."
        badge="SECURITY OPERATIONS"
        badgeVariant="red"
        badgeIcon={ShieldAlert}
        breadcrumbs={[
          { label: 'Security Operations', href: '/vulnerabilities' },
          { label: 'Select Repository' },
        ]}
        onSelectRepo={(qube) => {
          setQubeFilter(qube.id);
          navigate(`/vulnerabilities?qubeId=${qube.id}`, { replace: true });
        }}
        onSeeFindings={(qube) => {
          setQubeFilter(qube.id);
          navigate(`/vulnerabilities?qubeId=${qube.id}`, { replace: true });
        }}
        onLaunchRemediation={(qube) => {
          navigate(`/remediation?qubeId=${qube.id}`);
        }}
        preloadedQubes={qubes.length > 0 ? qubes : undefined}
        preloadedFindings={findings.length > 0 ? findings : undefined}
      />
    );
  }

  return (
    <div className="space-y-6 pb-12 selection:bg-[#FF3B3B] selection:text-white">
      {/* 1. Header */}
      <PageHeader
        icon={ShieldAlert}
        badge="SECURITY OPERATIONS"
        badgeVariant="red"
        title="Vulnerabilities & Findings Explorer"
        subtitle="Triaged security findings across Semgrep SAST, Gitleaks secrets, and Trivy SCA with 1-click R-Agent AI remediation."
        breadcrumbs={[
          { label: 'Security Operations', href: '/vulnerabilities' },
          { label: activeQube?.qubeName || 'Findings Explorer' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setIsRefreshing(true);
                loadData();
              }}
              className="px-3.5 py-2 bg-[#121620] hover:bg-white/10 border border-[#FF3B3B]/25 rounded-xl text-xs font-mono font-bold text-white transition-all flex items-center gap-2 cursor-pointer shadow-md"
            >
              <RotateCw className={`w-3.5 h-3.5 text-[#FF3B3B] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <Link
              to="/remediation/campaigns"
              className="px-4 py-2 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:brightness-110 text-white rounded-xl text-xs font-bold uppercase tracking-wider font-mono transition-all flex items-center gap-2 shadow-lg shadow-[#FF3B3B]/25 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Launch Remediation Campaign</span>
            </Link>
          </div>
        }
      />

      {/* 2. Active Repository Context Banner */}
      <ActiveRepoBanner
        qube={activeQube}
        totalFindingsCount={filteredFindings.length}
        criticalFindingsCount={stats.critical}
        onSwitchRepo={() => {
          setQubeFilter('');
          navigate('/vulnerabilities', { replace: true });
        }}
        showFindingsShortcut={false}
        showRemediationShortcut={true}
      />

      {/* 2. Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <MetricStatCard
          icon={ShieldAlert}
          title="Total Findings"
          value={stats.total}
          subtitle="Identified across codebases"
          badge="Total"
          badgeColor="zinc"
        />
        <MetricStatCard
          icon={AlertTriangle}
          title="Critical Severities"
          value={stats.critical}
          subtitle="Immediate patch required"
          badge="Critical"
          badgeColor="red"
          onClick={() => setSeverityFilter('CRITICAL')}
        />
        <MetricStatCard
          icon={ShieldAlert}
          title="High Severities"
          value={stats.high}
          subtitle="High priority backlog"
          badge="High"
          badgeColor="amber"
          onClick={() => setSeverityFilter('HIGH')}
        />
        <MetricStatCard
          icon={ShieldCheck}
          title="Medium / Low"
          value={stats.medium}
          subtitle="Scheduled resolution"
          badge="Standard"
          badgeColor="blue"
        />
      </div>

      {/* 3. Findings Filter & Table */}
      <div className="bg-[#121620]/90 border border-[#FF3B3B]/20 rounded-2xl p-5 shadow-xl backdrop-blur-xl space-y-4">
        {/* Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              placeholder="Search by title, rule ID, CWE, file path..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-[#05070A] border border-white/10 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Severity Filter */}
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="bg-[#05070A] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>

            {/* Tool Filter */}
            <select
              value={toolFilter}
              onChange={(e) => setToolFilter(e.target.value)}
              className="bg-[#05070A] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]"
            >
              <option value="ALL">All Scanners</option>
              <option value="SEMGREP">Semgrep SAST</option>
              <option value="GITLEAKS">Gitleaks Secrets</option>
              <option value="TRIVY">Trivy SCA</option>
            </select>

            {/* Qube Filter */}
            <select
              value={qubeFilter}
              onChange={(e) => setQubeFilter(e.target.value)}
              className="bg-[#05070A] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#FF3B3B]"
            >
              <option value="">All Repositories</option>
              {qubes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Findings Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10 text-[#71717A] text-[11px]">
                <th className="py-2.5 px-3">Vulnerability Finding</th>
                <th className="py-2.5 px-3">Severity</th>
                <th className="py-2.5 px-3">Scanner Engine</th>
                <th className="py-2.5 px-3">Location</th>
                <th className="py-2.5 px-3">Repository</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredFindings.map((f) => {
                const isCrit = (f.severity || '').toUpperCase() === 'CRITICAL';
                const isHigh = (f.severity || '').toUpperCase() === 'HIGH';

                return (
                  <tr
                    key={f.id}
                    onClick={() => navigate(`/vulnerabilities/${f.id}`)}
                    className="hover:bg-white/5 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-3">
                      <div>
                        <div className="font-bold text-white group-hover:text-[#FF3B3B] transition-colors font-sans text-xs">
                          {f.title || f.ruleId || 'Security Finding'}
                        </div>
                        <div className="text-[10px] text-[#FF3B3B] mt-0.5 font-mono">
                          {f.ruleId || 'SECURITY-AUDIT'} {f.cve && `• ${f.cve}`}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          isCrit
                            ? 'bg-rose-950 text-rose-400 border border-rose-800'
                            : isHigh
                            ? 'bg-amber-950 text-amber-400 border border-amber-800'
                            : 'bg-blue-950 text-blue-400 border border-blue-800'
                        }`}
                      >
                        {f.severity || 'Medium'}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-[#A1A1AA]">
                      <span className="px-2 py-0.5 rounded bg-[#0A0D13] border border-white/10 text-[10px]">
                        {f.toolName || f.scanner || 'Scanner'}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-[#A1A1AA] truncate max-w-[200px]">
                      {f.filePath}:{f.lineNumber}
                    </td>

                    <td className="py-3 px-3 font-sans font-bold text-white">
                      {f.qubeName || 'Primary Workspace'}
                    </td>

                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/ai-remediation?findingId=${f.id}`);
                        }}
                        className="px-2.5 py-1 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:brightness-110 text-white rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <Bot className="w-3 h-3" />
                        <span>Remediate</span>
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredFindings.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#71717A]">
                    No security findings matching the active filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

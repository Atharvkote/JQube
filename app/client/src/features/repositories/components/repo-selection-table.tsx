// JQube — Repository Selection Table & Active Repository Bar Component (TSX)
// Standardized repository selection flow for Security Operations, Remediation Studio, Scan History, Campaigns, and Scanner Operations.

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  FolderGit2,
  FolderPlus,
  GitBranch,
  ShieldAlert,
  ShieldCheck,
  Bot,
  Search,
  RotateCw,
  Clock,
  Activity,
  Layers,
  ChevronRight,
  ArrowLeftRight,
  AlertTriangle,
  Play,
  LucideIcon,
  ExternalLink,
} from 'lucide-react';
import { FaGithub } from 'react-icons/fa';
import PageHeader from '@/shared/components/data-display/page-header';
import MetricStatCard from '@/shared/components/data-display/metric-stat-card';
import { qubeService, isFindingForQube, isScanForQube } from '@/features/qubes/services/qube.service';
import StatusIndicator from '@/shared/components/data-display/status-indicator';
import { toast } from 'sonner';

// Language Color Palette
const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178C6',
  JavaScript: '#F1E05A',
  Python: '#3572A5',
  Java: '#E76F00',
  Go: '#00ADD8',
  Rust: '#DEA584',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Shell: '#89E051',
  Ruby: '#CC342D',
  'C++': '#F34B7D',
  'C#': '#239120',
  YAML: '#CB171E',
  Docker: '#2496ED',
};

export interface RepoSelectionTableProps {
  pageTitle: string;
  pageSubtitle: string;
  badge?: string;
  badgeVariant?: 'red' | 'emerald' | 'amber' | 'blue' | 'zinc';
  badgeIcon?: LucideIcon;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  targetActionLabel?: string;
  targetActionIcon?: LucideIcon;
  onSelectRepo: (qube: any) => void;
  onSeeFindings?: (qube: any) => void;
  onLaunchRemediation?: (qube: any) => void;
  // Optional preloaded qubes/findings to save network calls
  preloadedQubes?: any[];
  preloadedFindings?: any[];
}

export default function RepoSelectionTable({
  pageTitle,
  pageSubtitle,
  badge = 'SECURITY OPERATIONS',
  badgeVariant = 'red',
  badgeIcon: BadgeIcon = ShieldAlert,
  breadcrumbs = [{ label: 'Select Repository' }],
  targetActionLabel,
  targetActionIcon: TargetIcon = ChevronRight,
  onSelectRepo,
  onSeeFindings,
  onLaunchRemediation,
  preloadedQubes,
  preloadedFindings,
}: RepoSelectionTableProps) {
  const navigate = useNavigate();
  const [qubes, setQubes] = useState<any[]>(preloadedQubes || []);
  const [findings, setFindings] = useState<any[]>(preloadedFindings || []);
  const [scans, setScans] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'critical' | 'vulnerable' | 'clean'>('all');
  const [isLoading, setIsLoading] = useState(!preloadedQubes);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [allQubes, allFindings, allScans] = await Promise.all([
        qubeService.getQubes().catch(() => []),
        qubeService.getAllFindings().catch(() => []),
        qubeService.getAllScans().catch(() => []),
      ]);

      setQubes(allQubes || []);
      setFindings(allFindings || []);
      setScans(allScans || []);
    } catch (err) {
      console.error('Failed to load repositories from server:', err);
      setQubes([]);
      setFindings([]);
      setScans([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!preloadedQubes) {
      loadData();
    }
  }, [preloadedQubes]);

  useEffect(() => {
    if (preloadedQubes && preloadedQubes.length > 0) {
      setQubes(preloadedQubes);
    }
  }, [preloadedQubes]);

  useEffect(() => {
    if (preloadedFindings && preloadedFindings.length > 0) {
      setFindings(preloadedFindings);
    }
  }, [preloadedFindings]);

  // Compute repo-level statistics
  const repoStats = useMemo(() => {
    return qubes.map((qube) => {
      const qubeFindings = findings.filter((f) => isFindingForQube(f, qube));

      const criticalCount = qubeFindings.filter(
        (f) => (f.severity || '').toUpperCase() === 'CRITICAL'
      ).length;
      const highCount = qubeFindings.filter(
        (f) => (f.severity || '').toUpperCase() === 'HIGH'
      ).length;
      const mediumCount = qubeFindings.filter(
        (f) => (f.severity || '').toUpperCase() === 'MEDIUM'
      ).length;
      const lowCount = qubeFindings.filter(
        (f) => (f.severity || '').toUpperCase() === 'LOW'
      ).length;

      const totalCount = qubeFindings.length;

      const qubeScans = scans.filter((s) => isScanForQube(s, qube));
      const latestScan = qubeScans[0];
      const hasScans = qubeScans.length > 0;

      return {
        qube,
        totalCount,
        criticalCount,
        highCount,
        mediumCount,
        lowCount,
        latestScan,
        hasScans,
      };
    });
  }, [qubes, findings, scans]);

  // Filtered list
  const filteredRepos = useMemo(() => {
    return repoStats.filter(({ qube, totalCount, criticalCount }) => {
      const q = search.toLowerCase();
      const name = (
        qube.qubeName ||
        qube.repoName ||
        qube.fullName ||
        qube.name ||
        ''
      ).toLowerCase();
      const lang = (qube.language || '').toLowerCase();
      const branch = (qube.defaultBranch || qube.targetBranch || 'main').toLowerCase();

      const matchesSearch = !search || name.includes(q) || lang.includes(q) || branch.includes(q);

      if (!matchesSearch) return false;

      if (filterMode === 'critical') return criticalCount > 0;
      if (filterMode === 'vulnerable') return totalCount > 0;
      if (filterMode === 'clean') return totalCount === 0;
      return true;
    });
  }, [repoStats, search, filterMode]);

  // High level overview metrics
  const totalRepos = qubes.length;
  const vulnerableRepos = repoStats.filter((r) => r.totalCount > 0).length;
  const totalCriticals = repoStats.reduce((acc, r) => acc + r.criticalCount, 0);
  const cleanRepos = repoStats.filter((r) => r.totalCount === 0).length;

  const handleFindingsClick = (qube: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onSeeFindings) {
      onSeeFindings(qube);
    } else {
      navigate(`/vulnerabilities?qubeId=${qube.id}`);
    }
  };

  const handleRemediationClick = (qube: any, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onLaunchRemediation) {
      onLaunchRemediation(qube);
    } else {
      navigate(`/remediation?qubeId=${qube.id}`);
    }
  };

  return (
    <div className="space-y-6 pb-12 selection:bg-[#FF3B3B] selection:text-white font-sans">
      {/* 1. Page Header */}
      <PageHeader
        icon={BadgeIcon}
        badge={badge}
        badgeVariant={badgeVariant}
        title={pageTitle}
        subtitle={pageSubtitle}
        breadcrumbs={breadcrumbs}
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
              <span>Refresh Repos</span>
            </button>
            <Link
              to="/create-qube"
              className="px-4 py-2 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:brightness-110 text-white rounded-xl text-xs font-bold uppercase tracking-wider font-mono transition-all flex items-center gap-2 shadow-lg shadow-[#FF3B3B]/25 cursor-pointer active:scale-95"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Import Repo</span>
            </Link>
          </div>
        }
      />

      {/* 2. Top Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <MetricStatCard
          icon={FolderGit2}
          title="Connected Repositories"
          value={totalRepos}
          subtitle="Registered in workspace"
          badge="Total"
          badgeColor="zinc"
          onClick={() => setFilterMode('all')}
        />
        <MetricStatCard
          icon={AlertTriangle}
          title="Critical Severities"
          value={totalCriticals}
          subtitle="Immediate patch needed"
          badge="Critical"
          badgeColor="red"
          onClick={() => setFilterMode('critical')}
        />
        <MetricStatCard
          icon={ShieldAlert}
          title="Vulnerable Codebases"
          value={vulnerableRepos}
          subtitle="Triaged active findings"
          badge="Action Required"
          badgeColor="amber"
          onClick={() => setFilterMode('vulnerable')}
        />
        <MetricStatCard
          icon={ShieldCheck}
          title="Clean Codebases"
          value={cleanRepos}
          subtitle="Passes zero-tolerance gate"
          badge="Hardened"
          badgeColor="emerald"
          onClick={() => setFilterMode('clean')}
        />
      </div>

      {/* 3. Repository Selection Card & Table */}
      <div className="bg-[#0A0D14]/90 border border-[#FF3B3B]/20 rounded-2xl p-5 shadow-2xl backdrop-blur-xl space-y-4">
        {/* Table Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              placeholder="Search repository by name, language, branch..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-[#05070A] border border-white/10 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] font-mono transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono text-[#71717A] mr-1">Filter:</span>
            {[
              { id: 'all', label: 'All Codebases' },
              { id: 'critical', label: 'Critical Only' },
              { id: 'vulnerable', label: 'Has Findings' },
              { id: 'clean', label: 'Clean' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterMode(f.id as any)}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
                  filterMode === f.id
                    ? 'bg-[#FF3B3B] text-white shadow-md shadow-[#FF3B3B]/25 font-bold'
                    : 'bg-[#121620] text-[#A1A1AA] hover:text-white border border-white/10'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table Notice */}
        <div className="flex items-center justify-between px-1 text-xs text-[#71717A] font-mono">
          <span>Select a repository row or use actions below to proceed:</span>
          <span>Showing {filteredRepos.length} of {qubes.length} repositories</span>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10 text-[#71717A] text-[11px] uppercase tracking-wider">
                <th className="py-3 px-4">Repository</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Security Findings</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredRepos.map(({ qube, totalCount, criticalCount, highCount, latestScan, hasScans }) => {
                const displayName =
                  qube.qubeName || qube.repoName || qube.fullName || qube.name || 'Repository';
                const branch = qube.defaultBranch || qube.targetBranch || 'main';
                const lang = qube.language || 'Java';
                const langColor = LANG_COLORS[lang] || '#B91C1C';
                const isClean = totalCount === 0;
                const isScanning = latestScan?.status === 'RUNNING' || latestScan?.status === 'QUEUED';

                return (
                  <tr
                    key={qube.id}
                    onClick={() => onSelectRepo(qube)}
                    className="hover:bg-white/[0.04] transition-colors cursor-pointer group"
                  >
                    {/* Repository Name & Language */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-[#121620] border border-white/10 group-hover:border-[#FF3B3B]/40 group-hover:bg-[#FF3B3B]/10 transition-colors">
                          <FolderGit2 className="w-4 h-4 text-[#FF3B3B]" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white font-sans text-xs group-hover:text-[#FF3B3B] transition-colors truncate">
                            {displayName}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="flex items-center gap-1 text-[10px] text-[#A1A1AA] font-mono">
                              <span
                                className="w-1.5 h-1.5 rounded-full inline-block"
                                style={{ backgroundColor: langColor }}
                              />
                              {lang}
                            </span>
                            {qube.githubUrl && (
                              <a
                                href={qube.githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-[10px] text-[#52525B] hover:text-[#A1A1AA] flex items-center gap-0.5"
                                title="View on GitHub"
                              >
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Branch */}
                    <td className="py-3.5 px-4 text-[#A1A1AA]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#121620] border border-white/10 text-[11px] font-mono text-zinc-300">
                        <GitBranch className="w-3 h-3 text-[#FF3B3B]" />
                        {branch}
                      </span>
                    </td>

                    {/* Security Findings & Severities */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-mono font-bold text-xs ${
                            totalCount > 0 ? 'text-white' : 'text-emerald-400'
                          }`}
                        >
                          {totalCount} {totalCount === 1 ? 'Finding' : 'Findings'}
                        </span>
                        {criticalCount > 0 && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-rose-950/80 text-rose-400 border border-rose-800">
                            {criticalCount} Critical
                          </span>
                        )}
                        {highCount > 0 && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-amber-950/80 text-amber-400 border border-amber-800">
                            {highCount} High
                          </span>
                        )}
                        {isClean && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                            Zero Vulnerabilities
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Scan Health Indicator & Tooltip Bubble */}
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center">
                        <StatusIndicator
                          status={
                            isScanning
                              ? 'RUNNING'
                              : !hasScans && totalCount === 0
                              ? 'PENDING'
                              : isClean
                              ? 'SUCCESS'
                              : 'FAILED'
                          }
                          label={
                            isScanning
                              ? 'Scanning in Progress'
                              : !hasScans && totalCount === 0
                              ? 'Ready: No Scans Run Yet'
                              : isClean
                              ? 'Success: Clean / Zero Vulnerabilities'
                              : `${totalCount} Findings Identified (${criticalCount} Critical, ${highCount} High)`
                          }
                          size="sm"
                        />
                      </div>
                    </td>

                    {/* Actions Column */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* 1. See Findings Button */}
                        <button
                          type="button"
                          onClick={(e) => handleFindingsClick(qube, e)}
                          title="See Security Findings for this repository"
                          className="px-2.5 py-1.5 bg-[#121620] hover:bg-white/10 text-white border border-[#FF3B3B]/30 hover:border-[#FF3B3B] rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm shrink-0 whitespace-nowrap"
                        >
                          <ShieldAlert className="w-3 h-3 text-[#FF3B3B]" />
                          <span>See Findings</span>
                        </button>

                        {/* 2. Launch Remediation Studio Button */}
                        <button
                          type="button"
                          onClick={(e) => handleRemediationClick(qube, e)}
                          title="Launch AI Remediation Studio for this repository"
                          className="px-3 py-1.5 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:brightness-110 active:scale-95 text-white rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-md shadow-[#FF3B3B]/25 shrink-0 whitespace-nowrap"
                        >
                          <Bot className="w-3 h-3" />
                          <span>Launch Remediation Studio</span>
                        </button>

                        {/* 3. Optional contextual action button (e.g. if on Scan History, never duplicate See Findings) */}
                        {targetActionLabel && targetActionLabel.toLowerCase() !== 'see findings' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectRepo(qube);
                            }}
                            className="px-2.5 py-1.5 bg-[#05070D] hover:bg-[#121620] text-zinc-300 hover:text-white border border-white/10 rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <TargetIcon className="w-3 h-3" />
                            <span>{targetActionLabel}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredRepos.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#71717A]">
                    <div className="max-w-md mx-auto space-y-2">
                      <FolderGit2 className="w-8 h-8 text-[#52525B] mx-auto" />
                      <div className="text-sm font-bold text-white">No repositories found</div>
                      <div className="text-xs text-[#52525B]">
                        No repositories match your active search and filter criteria.
                      </div>
                      <div className="pt-2">
                        <Link
                          to="/create-qube"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FF3B3B] text-white rounded-lg text-xs font-bold font-mono hover:brightness-110"
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                          <span>Import New Repository</span>
                        </Link>
                      </div>
                    </div>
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

// ─── Top Active Repository Header Banner ──────────────────────────────────
export interface ActiveRepoBannerProps {
  qube: any;
  totalFindingsCount?: number;
  criticalFindingsCount?: number;
  onSwitchRepo: () => void;
  showFindingsShortcut?: boolean;
  showRemediationShortcut?: boolean;
}

export function ActiveRepoBanner({
  qube,
  totalFindingsCount,
  criticalFindingsCount,
  onSwitchRepo,
  showFindingsShortcut = true,
  showRemediationShortcut = true,
}: ActiveRepoBannerProps) {
  const navigate = useNavigate();
  const repoName =
    qube?.qubeName || qube?.repoName || qube?.fullName || qube?.name || 'Active Repository';
  const branch = qube?.defaultBranch || qube?.targetBranch || 'main';
  const lang = qube?.language || 'Java';
  const langColor = LANG_COLORS[lang] || '#B91C1C';

  return (
    <div className="bg-[#0A0D14]/95 border border-[#FF3B3B]/25 rounded-xl p-3.5 px-4 shadow-xl backdrop-blur-xl flex flex-col md:flex-row md:items-center justify-between gap-3 font-sans">
      {/* Left: Active Repo Info */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="p-2 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B] shrink-0">
          <FolderGit2 className="w-4 h-4" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-widest text-[#71717A] font-bold">
              Active Repository:
            </span>
            <span className="font-bold text-white text-sm font-sans truncate">{repoName}</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#121620] border border-white/10 text-[10px] font-mono text-zinc-300">
              <GitBranch className="w-2.5 h-2.5 text-[#FF3B3B]" />
              {branch}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#121620] border border-white/10 text-[10px] font-mono text-[#A1A1AA]">
              <span
                className="w-1.5 h-1.5 rounded-full inline-block"
                style={{ backgroundColor: langColor }}
              />
              {lang}
            </span>
          </div>

          {(totalFindingsCount !== undefined || criticalFindingsCount !== undefined) && (
            <div className="flex items-center gap-2 mt-1 text-[11px] font-mono text-[#71717A]">
              <span>Findings: <strong className="text-white">{totalFindingsCount ?? 0}</strong></span>
              {(criticalFindingsCount ?? 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-rose-950/80 text-rose-400 border border-rose-800 text-[10px] font-bold">
                  {criticalFindingsCount} Critical
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Quick Actions */}
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {showFindingsShortcut && (
          <button
            type="button"
            onClick={() => navigate(`/vulnerabilities?qubeId=${qube?.id || ''}`)}
            className="px-2.5 py-1.5 bg-[#121620] hover:bg-white/10 text-white border border-[#FF3B3B]/30 hover:border-[#FF3B3B] rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-[#FF3B3B]" />
            <span>See Findings</span>
          </button>
        )}

        {showRemediationShortcut && (
          <button
            type="button"
            onClick={() => navigate(`/remediation?qubeId=${qube?.id || ''}`)}
            className="px-3 py-1.5 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] hover:brightness-110 active:scale-95 text-white rounded-lg text-xs font-mono font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-md shadow-[#FF3B3B]/25"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Launch Remediation Studio</span>
          </button>
        )}

        {/* Switch Repository Button */}
        <button
          type="button"
          onClick={onSwitchRepo}
          className="px-3 py-1.5 bg-[#05070D] hover:bg-[#121620] text-zinc-300 hover:text-white border border-white/15 rounded-lg text-xs font-mono font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 text-[#FF3B3B]" />
          <span>Switch Repository</span>
        </button>
      </div>
    </div>
  );
}

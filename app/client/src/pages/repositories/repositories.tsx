// JQube — Repositories Page — Enterprise Dark Obsidian Cyber UI
// Unified with JQube Design System: Interactive 3D Folder Thumbnails, Real Live API Data, and DevSecOps Cyber Controls

import { useState, useMemo, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '@/hooks';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  ChevronDown,
  Star,
  GitFork,
  RefreshCw,
  Zap,
  Terminal,
  Lock,
  Globe,
  FolderGit2,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  Check,
  LayoutGrid,
  LayoutList,
  PackagePlus,
  X,
  Clock,
  GitBranch,
  Activity,
  AlertCircle
} from 'lucide-react';
import { IoIosRocket } from 'react-icons/io';
import { FaGithub } from 'react-icons/fa';
import { SiVultr } from 'react-icons/si';
import { toast } from 'sonner';
import Folder from '@/components/ui/folder';
import { qubeService } from '@/services/qube-service';
import type { GithubRepo, Qube } from '@/types';

// Language Color Palette
const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178C6',
  JavaScript: '#F1E05A',
  Python: '#3572A5',
  Java: '#007396',
  Go: '#00ADD8',
  Rust: '#DEA584',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Shell: '#89E051',
  Ruby: '#CC342D',
  PHP: '#777BB4',
  'C++': '#F34B7D',
  'C#': '#239120',
  Markdown: '#71717A',
};

function formatRelativeDate(iso?: string): string {
  if (!iso) return 'recently';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ─── Modal: Quick Qube Provisioning ──────────────────────────────────────────
interface QuickProvisionModalProps {
  repo: GithubRepo;
  onConfirm: (repo: GithubRepo, name: string) => Promise<void>;
  onClose: () => void;
  loading: boolean;
}

function QuickProvisionModal({ repo, onConfirm, onClose, loading }: QuickProvisionModalProps) {
  const [qubeName, setQubeName] = useState(repo.name);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qubeName.trim()) {
      setError('Please provide a valid Qube instance name.');
      return;
    }
    await onConfirm(repo, qubeName.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={!loading ? onClose : undefined}
        className="absolute inset-0 bg-[#07080B]/85 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.25 }}
        className="relative w-full max-w-lg z-10"
      >
        <div className="bg-[#0E121A] border border-white/[0.12] rounded-xl p-6 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-36 h-36 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex items-start justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B]">
                <PackagePlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Create Security Qube</h3>
                <p className="text-[11px] text-[#8E939E]">Provision automated DevSecOps sandbox for this repository</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={loading}
              className="p-1.5 rounded-lg text-[#71717A] hover:text-white hover:bg-white/5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-wider font-bold text-[#8E939E]">
                  Repository Identifier
                </label>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
                  <Lock className="w-3 h-3 text-zinc-500" /> Locked
                </span>
              </div>
              <div className="px-3.5 py-2.5 bg-[#090C12] border border-white/[0.08] rounded-xl flex items-center justify-between text-xs text-zinc-200 font-mono">
                <div className="flex items-center gap-2 truncate">
                  <FaGithub className="w-4 h-4 text-[#FF3B3B] shrink-0" />
                  <span className="truncate font-semibold">{repo.full_name}</span>
                </div>
                <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase font-mono border ${repo.private
                  ? 'bg-red-500/10 text-red-400 border-red-500/20'
                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  }`}>
                  {repo.private ? 'Private' : 'Public'}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-[#8E939E] mb-1.5">
                Security Qube Name <span className="text-[#FF3B3B]">*</span>
              </label>
              <input
                type="text"
                value={qubeName}
                onChange={(e) => {
                  setQubeName(e.target.value);
                  setError(null);
                }}
                disabled={loading}
                className="w-full px-3.5 py-2.5 bg-[#090C12] border border-[#FF3B3B]/40 focus:border-[#FF3B3B] rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#FF3B3B] font-mono transition-all"
                placeholder="Enter custom Qube name"
              />
              {error && <p className="text-[11px] text-red-400 mt-1 font-mono">{error}</p>}
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-[#8E939E] mb-1.5">
                Engine Suite
              </label>
              <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B] px-2.5 py-1 rounded-lg">
                  <GitBranch className="w-3 h-3" /> Branch: {repo.default_branch || 'main'}
                </span>
                <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 text-zinc-300 px-2.5 py-1 rounded-lg">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" /> Semgrep + Gitleaks + Trivy
                </span>
              </div>
            </div>

            <div className="flex gap-3 pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="flex-1 py-2.5 rounded-xl bg-[#0A0D13] border border-white/10 text-[#A1A1AA] hover:text-white hover:border-white/20 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-bold text-xs tracking-wider transition-all shadow-md shadow-[#FF3B3B]/25 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <span>Activate Qube</span>
                    <IoIosRocket className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Repositories() {
  const navigate = useNavigate();
  const { triggerScan } = useApp();

  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Public' | 'Private' | 'Sources' | 'Forks'>('All');
  const [langFilter, setLangFilter] = useState<string>('All');
  const [sortOption, setSortOption] = useState<'Last updated' | 'Name' | 'Stars'>('Last updated');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');

  const [openDropdown, setOpenDropdown] = useState<'type' | 'language' | 'sort' | null>(null);
  const [starredSet, setStarredSet] = useState<Set<number>>(new Set());

  // Quick provision modal
  const [selectedRepoForQube, setSelectedRepoForQube] = useState<GithubRepo | null>(null);
  const [provisioning, setProvisioning] = useState(false);

  // Fetch real repositories from API with no dummy or fallback seed data
  const loadRepositories = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const { repos: apiRepos } = await qubeService.getAllRepositoriesWithQubes();
      setRepos(apiRepos || []);
    } catch (err: any) {
      console.error('Failed to load repositories', err);
      setFetchError(
        err?.response?.data?.message ||
        'Unable to fetch repositories from GitHub. Please verify that your GitHub account is connected.'
      );
      setRepos([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRepositories();
  }, []);

  const toggleStar = (repoId: number) => {
    setStarredSet((prev) => {
      const next = new Set(prev);
      if (next.has(repoId)) {
        next.delete(repoId);
        toast.info('Removed repository from starred list');
      } else {
        next.add(repoId);
        toast.success('Starred repository!');
      }
      return next;
    });
  };

  const handleStartScan = async (qube: Qube) => {
    try {
      if (triggerScan) {
        await triggerScan(qube.id);
      } else {
        await qubeService.startScan(qube.id, 'HEAD', 'ALL');
      }
      toast.success(`Security scan started for ${qube.qubeName}`);
      navigate(`/scan-qube/${qube.id}`, { state: { qube, autoStart: true } });
    } catch {
      navigate(`/scan-qube/${qube.id}`, { state: { qube, autoStart: true } });
    }
  };

  const handleProvisionConfirm = async (repo: GithubRepo, customName: string) => {
    setProvisioning(true);
    try {
      await qubeService.importRepository(repo, customName);
      toast.success(`Qube "${customName}" activated!`);
      setSelectedRepoForQube(null);
      await loadRepositories();
      navigate('/manage-qube');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create Qube');
    } finally {
      setProvisioning(false);
    }
  };

  // Distinct language set from real repos
  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    repos.forEach((r) => {
      if (r.language) set.add(r.language);
    });
    return Array.from(set).sort();
  }, [repos]);

  // Filtered & sorted real repos
  const filteredRepos = useMemo(() => {
    return repos
      .filter((r) => {
        const q = searchTerm.toLowerCase().trim();
        const matchesSearch =
          !q ||
          r.name.toLowerCase().includes(q) ||
          (r.owner || '').toLowerCase().includes(q) ||
          (r.description || '').toLowerCase().includes(q) ||
          (r.topics || []).some((t) => t.toLowerCase().includes(q));

        let matchesType = true;
        if (typeFilter === 'Public') matchesType = !r.private;
        else if (typeFilter === 'Private') matchesType = Boolean(r.private);
        else if (typeFilter === 'Forks') matchesType = Boolean(r.fork);
        else if (typeFilter === 'Sources') matchesType = !r.fork;

        const matchesLang = langFilter === 'All' || r.language === langFilter;

        return matchesSearch && matchesType && matchesLang;
      })
      .sort((a, b) => {
        if (sortOption === 'Name') {
          return a.name.localeCompare(b.name);
        }
        if (sortOption === 'Stars') {
          return (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0);
        }
        const timeA = new Date(a.updated_at || 0).getTime();
        const timeB = new Date(b.updated_at || 0).getTime();
        return timeB - timeA;
      });
  }, [repos, searchTerm, typeFilter, langFilter, sortOption]);

  // Real Metric counts
  const totalRepos = repos.length;
  const protectedQubesCount = repos.filter((r) => Boolean(r.qube)).length;
  const publicCount = repos.filter((r) => !r.private).length;
  const privateCount = repos.filter((r) => Boolean(r.private)).length;

  return (
    <div
      className="space-y-6 overflow-visible"
      onClick={() => setOpenDropdown(null)}
    >
      {/* ── Page Header ── */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col lg:flex-row lg:items-end justify-between gap-5"
      >
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#FF3B3B]/10 border border-[#FF3B3B]/25 text-[10px] font-black uppercase tracking-widest text-[#FF3B3B] mb-2.5">
            <Terminal className="w-3 h-3" />
            <span>Codebase Registry</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-white flex items-center gap-3">
            <div className="p-2 bg-[#FF3B3B]/10 rounded-xl border border-[#FF3B3B]/20 text-[#FF3B3B]">
              <FolderGit2 className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
            Repositories
          </h1>
          <p className="text-xs text-[#71717A] mt-1.5 font-medium">
            {totalRepos} synchronized repositories available for automated DevSecOps analysis
          </p>
        </div>

        {/* Right Header Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={loadRepositories}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#12141A] border border-white/[0.08] hover:border-white/20 text-xs text-[#A1A1AA] hover:text-white transition-all cursor-pointer active:scale-95"
            title="Refresh repository catalog"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#FF3B3B]' : ''}`} />
            <span>Refresh</span>
          </button>

          <Link
            to="/create-qube"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000]
                      hover:brightness-110 text-white font-black text-xs uppercase tracking-wider transition-all duration-200
                      shadow-lg shadow-[#FF3B3B]/20 hover:shadow-[#FF3B3B]/35 active:translate-y-0"
          >
            <IoIosRocket className="w-3.5 h-3.5" />
            <span>New Qube</span>
          </Link>
        </div>
      </motion.div>

      {/* ── Metric Summary Tiles Row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Repositories</span>
            <FolderGit2 className="w-4 h-4 text-[#A1A1AA]" />
          </div>
          <div className="text-2xl font-black text-white">{totalRepos}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Synced codebases</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-emerald-500/20 backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Active Qubes</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">{protectedQubesCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Automated pipeline protected</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-blue-500/20 backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400">Public Repos</span>
            <Globe className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-black text-white">{publicCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Open source codebases</p>
        </div>

        <div className="p-4 rounded-xl bg-[#12141A]/90 border border-red-500/20 backdrop-blur-md">
          <div className="flex items-center justify-between text-[#71717A] mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-red-400">Private Repos</span>
            <Lock className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-2xl font-black text-red-400">{privateCount}</div>
          <p className="text-[10px] text-[#52525B] mt-0.5">Internal &amp; proprietary</p>
        </div>
      </div>

      {/* ── Filter and Search Bar ── */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between p-3 rounded-xl bg-[#12141A]/90 border border-white/[0.08] backdrop-blur-md">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Find a repository by name, topic, or owner..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-7 py-1.5 rounded-lg bg-[#0D0F14] border border-white/[0.08] text-xs text-white placeholder-[#52525B]
                       focus:outline-none focus:border-[#FF3B3B]/40 focus:ring-1 focus:ring-[#FF3B3B]/20 transition-all font-mono"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-500 hover:text-white"
            >
              ×
            </button>
          )}
        </div>

        {/* Dropdowns & View Toggle */}
        <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {/* Type Dropdown */}
          <div className="relative">
            <button
              onClick={() => setOpenDropdown(openDropdown === 'type' ? null : 'type')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border flex items-center gap-1.5 transition-all cursor-pointer ${typeFilter !== 'All'
                ? 'bg-[#FF3B3B]/15 text-[#FF3B3B] border-[#FF3B3B]/40 shadow-[0_0_12px_rgba(255,59,59,0.12)]'
                : 'bg-[#0D0F14] text-[#A1A1AA] hover:text-white border-white/[0.08] hover:border-white/20'
                }`}
            >
              <span>Type{typeFilter !== 'All' ? `: ${typeFilter}` : ''}</span>
              <ChevronDown className="w-3 h-3 text-[#FF3B3B]" />
            </button>

            {openDropdown === 'type' && (
              <div className="absolute right-0 sm:left-0 mt-1.5 w-44 rounded-xl bg-[#0D0F14] border border-white/[0.12] shadow-2xl py-1 z-50 text-xs backdrop-blur-xl">
                <div className="px-3 py-1.5 font-mono font-bold text-zinc-500 border-b border-white/[0.08] text-[10px] uppercase tracking-wider">
                  Filter by Type
                </div>
                {(['All', 'Public', 'Private', 'Sources', 'Forks'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setTypeFilter(t);
                      setOpenDropdown(null);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-[#FF3B3B]/10 hover:text-white transition-colors cursor-pointer font-mono text-xs ${typeFilter === t ? 'text-[#FF3B3B] font-bold bg-[#FF3B3B]/10' : 'text-zinc-300'
                      }`}
                  >
                    <span>{t}</span>
                    {typeFilter === t && <Check className="w-3 h-3 text-[#FF3B3B]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Language Dropdown */}
          <div className="relative">
            <button
              onClick={() => setOpenDropdown(openDropdown === 'language' ? null : 'language')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium border flex items-center gap-1.5 transition-all cursor-pointer ${langFilter !== 'All'
                ? 'bg-[#FF3B3B]/15 text-[#FF3B3B] border-[#FF3B3B]/40 shadow-[0_0_12px_rgba(255,59,59,0.12)]'
                : 'bg-[#0D0F14] text-[#A1A1AA] hover:text-white border-white/[0.08] hover:border-white/20'
                }`}
            >
              <span>Language{langFilter !== 'All' ? `: ${langFilter}` : ''}</span>
              <ChevronDown className="w-3 h-3 text-[#FF3B3B]" />
            </button>

            {openDropdown === 'language' && (
              <div className="absolute right-0 sm:left-0 mt-1.5 w-48 rounded-xl bg-[#0D0F14] border border-white/[0.12] shadow-2xl py-1 z-50 text-xs max-h-64 overflow-y-auto custom-scrollbar backdrop-blur-xl">
                <div className="px-3 py-1.5 font-mono font-bold text-zinc-500 border-b border-white/[0.08] text-[10px] uppercase tracking-wider">
                  Filter by Language
                </div>
                <button
                  onClick={() => {
                    setLangFilter('All');
                    setOpenDropdown(null);
                  }}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-[#FF3B3B]/10 hover:text-white transition-colors cursor-pointer font-mono text-xs ${langFilter === 'All' ? 'text-[#FF3B3B] font-bold bg-[#FF3B3B]/10' : 'text-zinc-300'
                    }`}
                >
                  <span>All Languages</span>
                  {langFilter === 'All' && <Check className="w-3 h-3 text-[#FF3B3B]" />}
                </button>
                {availableLanguages.map((l) => (
                  <button
                    key={l}
                    onClick={() => {
                      setLangFilter(l);
                      setOpenDropdown(null);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-[#FF3B3B]/10 hover:text-white transition-colors cursor-pointer font-mono text-xs ${langFilter === l ? 'text-[#FF3B3B] font-bold bg-[#FF3B3B]/10' : 'text-zinc-300'
                      }`}
                  >
                    <span>{l}</span>
                    {langFilter === l && <Check className="w-3 h-3 text-[#FF3B3B]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sort Dropdown */}
          <div className="relative">
            <button
              onClick={() => setOpenDropdown(openDropdown === 'sort' ? null : 'sort')}
              className="px-3 py-1.5 rounded-lg text-xs font-mono font-medium border bg-[#0D0F14] text-[#A1A1AA] hover:text-white border-white/[0.08] hover:border-white/20 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <span>Sort: {sortOption}</span>
              <ChevronDown className="w-3 h-3 text-[#FF3B3B]" />
            </button>

            {openDropdown === 'sort' && (
              <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-[#0D0F14] border border-white/[0.12] shadow-2xl py-1 z-50 text-xs backdrop-blur-xl">
                <div className="px-3 py-1.5 font-mono font-bold text-zinc-500 border-b border-white/[0.08] text-[10px] uppercase tracking-wider">
                  Sort Order
                </div>
                {(['Last updated', 'Name', 'Stars'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setSortOption(s);
                      setOpenDropdown(null);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-[#FF3B3B]/10 hover:text-white transition-colors cursor-pointer font-mono text-xs ${sortOption === s ? 'text-[#FF3B3B] font-bold bg-[#FF3B3B]/10' : 'text-zinc-300'
                      }`}
                  >
                    <span>{s}</span>
                    {sortOption === s && <Check className="w-3 h-3 text-[#FF3B3B]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Grid / List Mode Switcher */}
          <div className="flex items-center gap-1 bg-[#0D0F14] p-1 rounded-lg border border-white/[0.08]">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${viewMode === 'grid'
                ? 'bg-[#FF3B3B]/20 text-[#FF3B3B] shadow-sm'
                : 'text-zinc-500 hover:text-zinc-300'
                }`}
              title="Grid View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${viewMode === 'list'
                ? 'bg-[#FF3B3B]/20 text-[#FF3B3B] shadow-sm'
                : 'text-zinc-500 hover:text-zinc-300'
                }`}
              title="List View"
            >
              <LayoutList className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Active Filter Indicator */}
      {(searchTerm || typeFilter !== 'All' || langFilter !== 'All') && (
        <div className="flex items-center justify-between py-2 px-3.5 rounded-xl bg-[#12141A]/60 border border-white/[0.06] text-xs font-mono text-zinc-400">
          <div>
            Showing <strong className="text-white">{filteredRepos.length}</strong> {typeFilter !== 'All' ? typeFilter.toLowerCase() : ''} repositories
            {searchTerm && <span> matching <strong className="text-[#FF3B3B]">"{searchTerm}"</strong></span>}
            {langFilter !== 'All' && <span> in <strong className="text-white">{langFilter}</strong></span>}
          </div>
          <button
            onClick={() => {
              setSearchTerm('');
              setTypeFilter('All');
              setLangFilter('All');
            }}
            className="text-[#FF3B3B] hover:underline cursor-pointer flex items-center gap-1 font-bold text-[11px]"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* ── Error Banner State ── */}
      {fetchError && !loading && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-xs">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[#FF3B3B] shrink-0" />
            <div>
              <p className="font-bold text-white">{fetchError}</p>
              <p className="text-zinc-400 text-[11px] mt-0.5">Please check your GitHub connection or verify authorization.</p>
            </div>
          </div>
          <button
            onClick={loadRepositories}
            className="px-3.5 py-1.5 rounded-lg bg-[#FF3B3B]/20 hover:bg-[#FF3B3B]/30 text-white font-mono font-bold text-xs uppercase tracking-wider border border-[#FF3B3B]/40 transition-all cursor-pointer shrink-0"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* ── Loading State ── */}
      {loading && repos.length === 0 && (
        <div className="flex flex-col items-center justify-center py-28 text-center border border-white/[0.08] rounded-xl bg-[#0E121A]/80">
          <RefreshCw className="w-8 h-8 animate-spin text-[#FF3B3B] mb-3" />
          <p className="text-xs font-mono text-zinc-400">Synchronizing repositories from GitHub API...</p>
        </div>
      )}

      {/* ── Empty State ── */}
      {!loading && !fetchError && filteredRepos.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 text-center border border-white/[0.08] rounded-xl bg-[#0E121A]/80">
          <div className="p-3.5 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B] mb-3">
            <FolderGit2 className="w-8 h-8" />
          </div>
          <p className="text-base font-bold text-white mb-1">No repositories found</p>
          <p className="text-xs text-zinc-400 max-w-sm mb-4 font-mono">
            {searchTerm || typeFilter !== 'All' || langFilter !== 'All'
              ? 'Adjust your search query or reset filters to display all repositories.'
              : 'No repositories available. Connect your GitHub account or grant access to view your codebases.'}
          </p>
          {searchTerm || typeFilter !== 'All' || langFilter !== 'All' ? (
            <button
              onClick={() => {
                setSearchTerm('');
                setTypeFilter('All');
                setLangFilter('All');
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:border-[#FF3B3B]/60 text-xs font-mono font-bold text-white transition-all cursor-pointer"
            >
              Reset all filters
            </button>
          ) : (
            <button
              onClick={loadRepositories}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:border-[#FF3B3B]/60 text-xs font-mono font-bold text-white transition-all cursor-pointer flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Catalog</span>
            </button>
          )}
        </div>
      )}

      {/* ── Repositories Grid View (Folder as Thumbnail) ── */}
      {!loading && filteredRepos.length > 0 && viewMode === 'grid' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 overflow-visible">
          {filteredRepos.map((repo, index) => {
            const langColor = LANG_COLORS[repo.language || ''] || '#71717A';
            const topics = repo.topics || [];
            const isStarred = starredSet.has(repo.id);

            return (
              <motion.div
                key={repo.id}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: index * 0.04, duration: 0.35 }}
                className="flex flex-col p-5 border border-white/[0.08] bg-[#0E121A]/85 hover:bg-[#131722] hover:border-[#FF3B3B]/40 transition-all rounded-xl shadow-xl group relative overflow-visible hover:z-50 pt-6"
              >
                {/* Subtle hover glow */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-[#FF3B3B]/[0.03] rounded-full blur-2xl pointer-events-none group-hover:bg-[#FF3B3B]/[0.08] transition-all" />

                {/* ── Top Section: 3D Folder on Left, Repo Name & Metadata on Right ── */}
                <div className="flex items-start gap-5 sm:gap-6 z-30 w-full mb-3">
                  {/* Left: Folder Component Thumbnail with generous space */}
                  <div className="shrink-0 w-[145px] sm:w-[160px] h-[105px] flex items-center justify-start overflow-visible pt-1 pl-2 z-30">
                    <Folder
                      color={langColor === '#71717A' ? '#FF3B3B' : langColor}
                      size={1.3}
                      className="z-50 origin-left"
                      items={[
                        // Slot 0: Code Tab
                        <a
                          key="item-1"
                          href={repo.html_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r from-zinc-800 to-zinc-900 border border-white/20 hover:border-white text-zinc-300 hover:text-white transition-all cursor-pointer rounded-lg shadow-md shadow-black/80 group/tab select-none"
                          title="Open Code on GitHub"
                        >
                          <FaGithub className="w-3.5 h-3.5 transition-transform group-hover/tab:scale-110" />
                          <span className="text-[8px] font-black font-mono tracking-wider uppercase">CODE</span>
                        </a>,

                        // Slot 1: Scan (if qube exists) or Create (if no qube)
                        repo.qube ? (
                          <div
                            key="item-2"
                            className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r from-[#3a74b6]/20 to-blue-900/10 border border-[#3a74b6]/30 hover:bg-[#3a74b6]/20 hover:border-[#3a74b6]/60 hover:bg-blue-600/25 text-[#3B82F6] hover:text-white transition-all cursor-pointer rounded-lg border-blue-500/30 hover:border-blue-400 shadow-md shadow-black/80 group/tab select-none"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartScan(repo.qube!);
                            }}
                            title="Trigger Security Scan"
                          >
                            <SiVultr className="w-3.5 h-3.5 transition-transform group-hover/tab:scale-110" />
                            <span className="text-[8px] font-black font-mono tracking-wider uppercase text-blue-400 group-hover/tab:text-white">SCAN</span>
                          </div>
                        ) : (
                          <div
                            key="item-2"
                            className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-[#FF3B3B] hover:text-white transition-all cursor-pointer rounded-lg shadow-md shadow-black/80 group/tab select-none"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRepoForQube(repo);
                            }}
                            title="Create Security Qube"
                          >
                            <IoIosRocket className="w-3.5 h-3.5 transition-transform group-hover/tab:scale-110" />
                            <span className="text-[8px] font-black font-mono tracking-wider uppercase text-red-400 group-hover/tab:text-white">CREATE</span>
                          </div>
                        ),

                        // Slot 2: Star Tab
                        <div
                          key="item-3"
                          className={`w-full h-full z-50 p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r ${isStarred
                            ? 'from-amber-500/20 to-yellow-900/10 border-amber-500/40 text-amber-400'
                            : 'from-zinc-800 to-zinc-900 border-white/20 text-zinc-400'
                            } hover:text-white transition-all cursor-pointer rounded-lg shadow-md shadow-black/80 group/tab select-none`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleStar(repo.id);
                          }}
                          title={isStarred ? 'Unstar' : 'Star'}
                        >
                          <Star className={`w-3.5 h-3.5 transition-transform group-hover/tab:scale-110 ${isStarred ? 'fill-amber-400 text-amber-400' : ''}`} />
                          <span className="text-[8px] font-black font-mono tracking-wider uppercase">
                            {isStarred ? 'STARRED' : 'STAR'}
                          </span>
                        </div>,
                      ]}
                    />
                  </div>

                  {/* Right: Repository Name & Identifiers */}
                  <div className="flex-1 min-w-0 flex flex-col pt-0.5 justify-center">
                    <div className="flex items-center gap-2 mb-1">
                      <a
                        href={repo.html_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-base font-black text-white hover:text-[#FF3B3B] transition-colors truncate font-sans tracking-tight leading-tight"
                        title={repo.name}
                      >
                        {repo.name}
                      </a>
                      {repo.private && (
                        <span className="p-0.5 rounded bg-red-500/10 border border-red-500/25 shrink-0" title="Private Repository">
                          <Lock className="w-3 h-3 text-red-400" />
                        </span>
                      )}
                    </div>

                    {/* Full Name / Owner */}
                    <p className="text-[11px] text-[#A1A1AA] font-mono truncate" title={repo.full_name}>
                      {repo.full_name}
                    </p>

                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {repo.qube ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold border bg-emerald-500/10 text-emerald-400 border-emerald-500/25">
                          <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
                          ACTIVE QUBE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold border bg-zinc-800/60 text-zinc-500 border-zinc-700/40">
                          UNPROTECTED
                        </span>
                      )}

                      <span className="text-[10px] text-[#71717A] font-mono">
                        Updated {formatRelativeDate(repo.updated_at)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ── Middle Section: Description, Branch, Language, Topic Tags ── */}
                <div className="pt-3 border-t border-white/[0.06] space-y-2.5 z-0 flex-1">
                  {repo.description ? (
                    <p className="text-xs text-[#8E939E] line-clamp-2 leading-relaxed">
                      {repo.description}
                    </p>
                  ) : (
                    <p className="text-xs text-[#52525B] italic">No repository description provided</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                    <span className="flex items-center gap-1.5 bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B] px-2 py-1 rounded-md font-mono">
                      <GitBranch className="w-3 h-3" />
                      <span className="truncate max-w-[120px]">{repo.default_branch || 'main'}</span>
                    </span>

                    {repo.language && (
                      <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-2 py-1 rounded-md text-[#A1A1AA] font-mono">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: langColor }} />
                        {repo.language}
                      </span>
                    )}

                    <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 border border-white/10 text-zinc-400 font-mono">
                      <Star className="w-3 h-3 text-zinc-500" />
                      <span>{(repo.stargazers_count ?? 0) + (isStarred ? 1 : 0)}</span>
                    </span>

                    {(repo.forks_count ?? 0) > 0 && (
                      <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 border border-white/10 text-zinc-400 font-mono">
                        <GitFork className="w-3 h-3 text-zinc-500" />
                        <span>{repo.forks_count}</span>
                      </span>
                    )}
                  </div>

                  {topics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {topics.slice(0, 4).map((t) => (
                        <span
                          key={t}
                          onClick={() => setSearchTerm(t)}
                          className="px-2 py-0.5 rounded-md bg-[#161B26] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-[#FF3B3B]/30 text-[10px] font-mono transition-all cursor-pointer"
                        >
                          {t}
                        </span>
                      ))}
                      {topics.length > 4 && (
                        <span className="px-1.5 py-0.5 text-zinc-600 text-[10px] font-mono">
                          +{topics.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* ── Bottom Section: Action Buttons (Unified Cyber Buttons) ── */}
                <div className="mt-4 pt-3 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-2 z-10">
                  {/* View Code */}
                  <a
                    href={repo.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-white transition-all text-[10px] font-bold uppercase tracking-wider group/btn"
                    title="View Source on GitHub"
                  >
                    <span className="text-[#FF3B3B] font-mono font-bold text-xs group-hover/btn:animate-pulse">{'>_'}</span>
                    <span className="truncate">Code</span>
                  </a>

                  {repo.qube ? (
                    <>
                      {/* Scan */}
                      <button
                        onClick={() => handleStartScan(repo.qube!)}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-white transition-all text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        title="Trigger Security Scan"
                      >
                        <Zap className="w-3 h-3 text-[#FF3B3B] shrink-0" />
                        <span className="truncate">Scan</span>
                      </button>

                      {/* Findings */}
                      <button
                        onClick={() => navigate('/vulnerabilities')}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-white transition-all text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        title="View Security Findings"
                      >
                        <ShieldAlert className="w-3 h-3 text-red-400 shrink-0" />
                        <span className="truncate">Findings</span>
                      </button>

                      {/* Manage */}
                      <button
                        onClick={() => navigate('/manage-qube')}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-white transition-all text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        title="Manage Qube"
                      >
                        <Activity className="w-3 h-3 text-red-400 shrink-0" />
                        <span className="truncate">Manage</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {/* Create Qube Button across columns */}
                      <button
                        onClick={() => setSelectedRepoForQube(repo)}
                        className="col-span-2 sm:col-span-2 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-bold text-[10px] uppercase tracking-wider transition-all shadow-md shadow-[#FF3B3B]/25 active:scale-95 cursor-pointer"
                      >
                        <IoIosRocket className="w-3.5 h-3.5" />
                        <span>Create Qube</span>
                      </button>

                      {/* Star Button */}
                      <button
                        onClick={() => toggleStar(repo.id)}
                        className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-[#0A0D13] border border-white/10 hover:border-white/20 text-[#A1A1AA] hover:text-white transition-all text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        title={isStarred ? 'Unstar' : 'Star'}
                      >
                        <Star className={`w-3 h-3 ${isStarred ? 'fill-[#FF3B3B] text-[#FF3B3B]' : ''}`} />
                        <span>{isStarred ? 'Saved' : 'Star'}</span>
                      </button>
                    </>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ── Repositories List View (Folder as Thumbnail) ── */}
      {!loading && filteredRepos.length > 0 && viewMode === 'list' && (
        <div className="space-y-3 overflow-visible">
          {filteredRepos.map((repo, index) => {
            const langColor = LANG_COLORS[repo.language || ''] || '#71717A';
            const topics = repo.topics || [];
            const isStarred = starredSet.has(repo.id);

            return (
              <motion.div
                key={repo.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03, duration: 0.25 }}
                className="flex flex-col md:flex-row md:items-center justify-between p-4 border border-white/[0.08] bg-[#0E121A]/80 hover:bg-[#151A24] transition-all rounded-xl group hover:border-[#FF3B3B]/40 shadow-sm gap-4 overflow-visible relative hover:z-50"
              >
                {/* Left: 3D Folder Thumbnail + Repo Title + Badges + Description */}
                <div className="flex items-start md:items-center gap-4 min-w-0 flex-1 overflow-visible">
                  {/* Folder Thumbnail */}
                  <div className="shrink-0 w-[125px] sm:w-[140px] h-[95px] flex items-center justify-start overflow-visible pt-1 pl-1 z-30">
                    <Folder
                      color={langColor === '#71717A' ? '#FF3B3B' : langColor}
                      size={1.15}
                      className="z-50 origin-left"
                      items={[
                        // Slot 0: Code
                        <a
                          key="item-1"
                          href={repo.html_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r from-zinc-800 to-zinc-900 border border-white/20 hover:border-white text-zinc-300 hover:text-white transition-all cursor-pointer rounded-lg shadow-md shadow-black/80 group/tab select-none"
                          title="Open Code on GitHub"
                        >
                          <FaGithub className="w-3.5 h-3.5 transition-transform group-hover/tab:scale-110" />
                          <span className="text-[8px] font-black font-mono tracking-wider uppercase">CODE</span>
                        </a>,

                        // Slot 1: Scan or Create
                        repo.qube ? (
                          <div
                            key="item-2"
                            className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r from-[#3a74b6]/20 to-blue-900/10 border border-[#3a74b6]/30 hover:bg-[#3a74b6]/20 hover:border-[#3a74b6]/60 text-[#3B82F6] hover:text-white transition-all cursor-pointer rounded-lg shadow-md shadow-black/80 group/tab select-none"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartScan(repo.qube!);
                            }}
                            title="Trigger Security Scan"
                          >
                            <SiVultr className="w-3.5 h-3.5 transition-transform group-hover/tab:scale-110" />
                            <span className="text-[8px] font-black font-mono tracking-wider uppercase text-blue-400 group-hover/tab:text-white">SCAN</span>
                          </div>
                        ) : (
                          <div
                            key="item-2"
                            className="w-full h-full p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-[#FF3B3B] hover:text-white transition-all cursor-pointer rounded-lg shadow-md shadow-black/80 group/tab select-none"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRepoForQube(repo);
                            }}
                            title="Create Security Qube"
                          >
                            <IoIosRocket className="w-3.5 h-3.5 transition-transform group-hover/tab:scale-110" />
                            <span className="text-[8px] font-black font-mono tracking-wider uppercase text-red-400 group-hover/tab:text-white">CREATE</span>
                          </div>
                        ),

                        // Slot 2: Star Tab
                        <div
                          key="item-3"
                          className={`w-full h-full z-50 p-1.5 flex flex-col items-center justify-center gap-1 bg-gradient-to-r ${isStarred
                            ? 'from-amber-500/20 to-yellow-900/10 border-amber-500/40 text-amber-400'
                            : 'from-zinc-800 to-zinc-900 border-white/20 text-zinc-400'
                            } hover:text-white transition-all cursor-pointer rounded-lg shadow-md shadow-black/80 group/tab select-none`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleStar(repo.id);
                          }}
                          title={isStarred ? 'Unstar' : 'Star'}
                        >
                          <Star className={`w-3.5 h-3.5 transition-transform group-hover/tab:scale-110 ${isStarred ? 'fill-amber-400 text-amber-400' : ''}`} />
                          <span className="text-[8px] font-black font-mono tracking-wider uppercase">
                            {isStarred ? 'STARRED' : 'STAR'}
                          </span>
                        </div>,
                      ]}
                    />
                  </div>

                  {/* Repo Metadata */}
                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <a
                        href={repo.html_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-bold text-white hover:text-[#FF3B3B] transition-colors truncate font-sans"
                      >
                        {repo.name}
                      </a>

                      <span className="text-[11px] text-zinc-500 font-mono truncate">
                        ({repo.full_name})
                      </span>

                      {repo.private && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold border bg-red-500/10 text-red-400 border-red-500/20">
                          <Lock className="w-2.5 h-2.5" />
                          PRIVATE
                        </span>
                      )}

                      {repo.qube ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold border bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          ACTIVE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold border bg-zinc-800/60 text-zinc-500 border-zinc-700/40">
                          UNPROTECTED
                        </span>
                      )}

                      <span className="text-[10px] text-zinc-500 font-mono">
                        Updated {formatRelativeDate(repo.updated_at)}
                      </span>
                    </div>

                    {repo.description && (
                      <p className="text-[11px] text-zinc-400 truncate max-w-xl font-sans mt-0.5">
                        {repo.description}
                      </p>
                    )}

                    <div className="flex items-center gap-4 mt-2 font-mono text-[10px] text-zinc-400 flex-wrap">
                      {repo.language && (
                        <span className="flex items-center gap-1.5 font-medium">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: langColor }}
                          />
                          <span className="text-zinc-300">{repo.language}</span>
                        </span>
                      )}

                      <span className="flex items-center gap-1">
                        <GitBranch className="w-3 h-3 text-[#FF3B3B]" />
                        <span>{repo.default_branch || 'main'}</span>
                      </span>

                      <span className="flex items-center gap-1">
                        <Star className="w-3 h-3 text-zinc-500" />
                        <span>{(repo.stargazers_count ?? 0) + (isStarred ? 1 : 0)}</span>
                      </span>

                      {(repo.forks_count ?? 0) > 0 && (
                        <span className="flex items-center gap-1">
                          <GitFork className="w-3 h-3 text-zinc-500" />
                          <span>{repo.forks_count}</span>
                        </span>
                      )}

                      {topics.slice(0, 3).map((t) => (
                        <span key={t} className="px-1.5 py-0.5 rounded bg-[#161B26] text-zinc-400 border border-white/[0.06]">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right: Actions */}
                <div className="flex items-center gap-2 shrink-0 justify-end flex-wrap z-10">
                  <a
                    href={repo.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-white transition-all text-xs font-bold uppercase tracking-wider"
                    title="View Code on GitHub"
                  >
                    <span className="text-[#FF3B3B] font-mono text-xs font-bold">{'>_'}</span>
                    <span>Code</span>
                  </a>

                  {repo.qube ? (
                    <>
                      <button
                        onClick={() => handleStartScan(repo.qube!)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 text-white text-xs font-bold font-mono uppercase transition-all cursor-pointer"
                      >
                        <Zap className="w-3 h-3 text-[#FF3B3B]" />
                        <span>Scan</span>
                      </button>

                      <button
                        onClick={() => navigate('/manage-qube')}
                        className="px-3 py-1.5 rounded-lg bg-[#0A0D13] border border-white/10 hover:border-[#FF3B3B]/40 text-zinc-300 hover:text-white text-xs font-mono font-bold transition-all cursor-pointer"
                      >
                        Manage
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setSelectedRepoForQube(repo)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-[#FF3B3B]/25 active:scale-95 cursor-pointer"
                    >
                      <IoIosRocket className="w-3.5 h-3.5" />
                      <span>Create Qube</span>
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ── Quick Provision Modal ── */}
      <AnimatePresence>
        {selectedRepoForQube && (
          <QuickProvisionModal
            repo={selectedRepoForQube}
            onConfirm={handleProvisionConfirm}
            onClose={() => setSelectedRepoForQube(null)}
            loading={provisioning}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// JQube — Create Qube Page (Cyber DevSecOps Repository Import & 3D Qube Sandbox Provisioning)

import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { IoIosRocket } from "react-icons/io";
import {
  PackagePlus,
  Search,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  Package,
  Calendar,
  Lock,
  Globe,
  Terminal,
  Server,
  ShieldCheck,
  Cpu,
  Activity,
  Play,
  Layers,
  Sparkles,
  GitBranch,
  Brain,
  X,
} from 'lucide-react';
import { toast } from '@/components/ui/sonner';
import { FaGithub, FaTerminal, FaDocker } from 'react-icons/fa';
import { SiVultr, SiWpengine } from 'react-icons/si';
import { useApp } from '@/hooks/useApp';
import { qubeService } from '@/services/qube-service';
import CubeLoader from '@/components/shared/cube';
import type { GithubRepo, Qube } from '@/types';

// ─── Types ────────────────────────────────────────────────────────────────────
type Step = 'select' | 'importing' | 'success';

// ─── Helpers ─────────────────────────────────────────────────────────────────
function formatRelativeDate(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ─── Repo List Item ───────────────────────────────────────────────────────────
interface RepoListItemProps {
  repo: GithubRepo;
  onSelect: (repo: GithubRepo) => void;
  importing: boolean;
  githubProfile: any;
}

function RepoListItem({ repo, onSelect, importing, githubProfile }: RepoListItemProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center justify-between p-3.5 border border-white/[0.06] bg-[#0E121A]/80 hover:bg-[#151A24] transition-all rounded-xl mb-2 group hover:border-[#FF3B3B]/40 shadow-sm"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="p-1 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 shrink-0">
          {githubProfile?.avatarUrl ? (
            <img
              src={githubProfile.avatarUrl}
              alt={githubProfile.name || 'avatar'}
              className="w-7 h-7 rounded-md object-cover"
            />
          ) : (
            <div className="w-7 h-7 flex items-center justify-center">
              <FaGithub className="w-4 h-4 text-[#FF3B3B]" />
            </div>
          )}
        </div>

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs sm:text-sm font-bold text-white truncate font-sans">
              {repo.name}
            </h3>
            <span className="text-[10px] text-zinc-400 shrink-0 font-mono">
              • {formatRelativeDate(repo.updated_at)}
            </span>
            {repo.visibility === 'private' && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold border bg-red-500/10 text-red-400 border-red-500/20">
                <Lock className="w-2.5 h-2.5" />
                PRIVATE
              </span>
            )}
          </div>
          {repo.description && (
            <p className="text-[11px] text-zinc-400 truncate max-w-sm mt-0.5 font-sans">
              {repo.description}
            </p>
          )}
        </div>
      </div>

      <div className="shrink-0 ml-4">
        <button
          onClick={() => onSelect(repo)}
          disabled={importing}
          className="flex items-center gap-2 px-4 py-1 rounded-lg cursor-pointer bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/20 hover:border-[#FF3B3B]/60 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed group shadow-sm active:scale-95"
        >
          <span className="text-[#FF3B3B] font-mono text-sm tracking-tighter group-hover:animate-pulse">
            &gt;_
          </span>
          <span className="text-white font-bold uppercase text-[11px] font-mono tracking-wider">
            Create Qube
          </span>
        </button>
      </div>
    </motion.div>
  );
}

// ─── Configure Qube Modal ─────────────────────────────────────────────────────
interface ConfigureModalProps {
  repo: GithubRepo;
  onConfirm: (repo: GithubRepo, customName: string) => void;
  onClose: () => void;
  importing: boolean;
}

function ConfigureQubeModal({ repo, onConfirm, onClose, importing }: ConfigureModalProps) {
  const [qubeName, setQubeName] = useState(repo.name);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qubeName.trim()) {
      setError('Please provide a Qube instance name.');
      return;
    }
    onConfirm(repo, qubeName.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={!importing ? onClose : undefined}
        className="absolute inset-0 bg-[#07080B]/85 backdrop-blur-md"
      />

      {/* Modal */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.25 }}
        className="relative w-full max-w-lg"
      >
        <div className="bg-[#0E121A] border border-white/[0.12] rounded-xl p-6 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-36 h-36 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none" />

          {/* Header */}
          <div className="flex items-start justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B]">
                <PackagePlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Configure Security Qube</h3>
                <p className="text-[11px] text-[#8E939E]">Review parameters and customize your Qube name</p>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={importing}
              className="p-1.5 rounded-lg text-[#71717A] hover:text-white hover:bg-white/5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 1. Repository Name (Prefetched & Locked) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-wider font-bold text-[#8E939E] flex items-center gap-1.5">
                  <span>Repository Identifier</span>
                </label>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
                  <Lock className="w-3 h-3 text-zinc-500" /> Locked (Prefetched)
                </span>
              </div>
              <div className="px-3.5 py-2.5 bg-[#090C12] border border-white/[0.08] rounded-xl flex items-center justify-between text-xs text-zinc-200 font-mono">
                <div className="flex items-center gap-2 truncate">
                  <FaGithub className="w-4 h-4 text-[#FF3B3B] shrink-0" />
                  <span className="truncate font-semibold">{repo.full_name}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-white/5 text-zinc-400 shrink-0 font-sans">
                  {repo.visibility}
                </span>
              </div>
            </div>

            {/* 2. Qube Name Input (Below repo name, customizable) */}
            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-white mb-1.5">
                Qube Name <span className="text-[#FF3B3B]">*</span>
              </label>
              <input
                type="text"
                value={qubeName}
                onChange={(e) => {
                  setQubeName(e.target.value);
                  setError(null);
                }}
                placeholder="Enter Qube Name (e.g. core-auth-service)"
                className="w-full px-3.5 py-2.5 bg-[#090C12] border border-[#FF3B3B]/40 focus:border-[#FF3B3B] rounded-xl text-xs text-white font-mono placeholder-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#FF3B3B] transition-all"
                autoFocus
              />
              <p className="text-[10px] text-zinc-500 mt-1">
                This custom identifier will be displayed on your Qube cards, scanner console, and compliance reports.
              </p>
              {error && (
                <p className="text-xs text-[#FF6666] font-medium mt-1">{error}</p>
              )}
            </div>

            {/* 3. Description (Prefetched & Locked) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-wider font-bold text-[#8E939E]">
                  Repository Description
                </label>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
                  <Lock className="w-3 h-3 text-zinc-500" /> Locked
                </span>
              </div>
              <div className="p-3 bg-[#090C12] scrollbar-hide border border-white/[0.08] rounded-xl text-xs text-zinc-400 leading-relaxed  overflow-y-auto">
                {repo.description || <span className="italic text-zinc-600">No description provided in GitHub metadata.</span>}
              </div>
            </div>

            {/* 4. Branch & Engine Configuration (Prefetched & Locked) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-wider font-bold text-[#8E939E]">
                  Environment Configuration
                </label>
                <span className="flex items-center gap-1 text-[10px] text-zinc-500 font-mono">
                  <Lock className="w-3 h-3 text-zinc-500" /> Locked
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                <span className="flex items-center gap-1.5 bg-[#FF3B3B]/10 border border-[#FF3B3B]/20 text-[#FF3B3B] px-2.5 py-1 rounded-lg">
                  <GitBranch className="w-3 h-3" /> Branch: {repo.default_branch || 'main'}
                </span>
                <span className="flex items-center gap-1.5 bg-white/5 border border-white/10 text-zinc-300 px-2.5 py-1 rounded-lg">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" /> SAST + Secrets + SCA Enabled
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-3">
              <button
                type="button"
                onClick={onClose}
                disabled={importing}
                className="flex-1 py-2.5 rounded-xl bg-[#0A0D13] border border-white/10 text-[#A1A1AA] hover:text-white hover:border-white/20 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={importing}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-bold text-xs  tracking-wider transition-all shadow-md shadow-[#FF3B3B]/25 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <span>Launch Qube Sandbox</span>
                <IoIosRocket className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>
      </motion.div>
    </div>
  );
}

const IMPORT_STEPS = [
  { label: 'GitHub Verification', desc: 'Validating OAuth access & repository tree permissions' },
  { label: 'Sandbox Allocation', desc: 'Provisioning isolated DevSecOps Docker container runtime' },
  { label: 'Webhook Registration', desc: 'Binding automated push & pull-request security triggers' },
  { label: 'Scanner Engines Binding', desc: 'Mounting Semgrep SAST, Gitleaks Secrets & Trivy SCA' },
  { label: 'Finalizing Handshake', desc: 'Activating automated AI remediation & vulnerability matrix' },
];

// ─── Main Component ───────────────────────────────────────────────────────────
export default function CreateQube() {
  const navigate = useNavigate();
  const { githubProfile, user } = useApp();

  const [step, setStep] = useState<Step>('select');
  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(true);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [importing, setImporting] = useState(false);
  const [importedRepoName, setImportedRepoName] = useState('');
  const [createdQube, setCreatedQube] = useState<Qube | null>(null);
  const [visibleCount, setVisibleCount] = useState(6);
  const [repoStats, setRepoStats] = useState({ public: 0, private: 0 });

  const [configuringRepo, setConfiguringRepo] = useState<GithubRepo | null>(null);

  // Provisioning telemetry animation states
  const [importProgress, setImportProgress] = useState(0);
  const [importStepIndex, setImportStepIndex] = useState(0);
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);

  useEffect(() => {
    setVisibleCount(6);
  }, [searchQuery]);

  useEffect(() => {
    loadRepos();
  }, []);

  const loadRepos = async () => {
    setLoadingRepos(true);
    setRepoError(null);
    try {
      const { repos: data, stats } = await qubeService.getGithubRepositories();
      setRepos(data);
      setRepoStats(stats);
    } catch {
      setRepoError('Failed to load GitHub repositories. Please verify GitHub authentication.');
    } finally {
      setLoadingRepos(false);
    }
  };

  const filteredRepos = useMemo(() => {
    if (!searchQuery.trim()) return repos;
    const q = searchQuery.toLowerCase();
    return repos.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.owner.toLowerCase().includes(q) ||
        (r.description ?? '').toLowerCase().includes(q)
    );
  }, [repos, searchQuery]);

  const handleImport = async (repo: GithubRepo, customQubeName?: string) => {
    const finalQubeName = customQubeName?.trim() || repo.name;
    setImporting(true);
    setStep('importing');
    setImportProgress(10);
    setImportStepIndex(0);
    setImportedRepoName(finalQubeName);
    setTerminalLogs([
      `[INIT] Handshake initiated with GitHub API for "${repo.full_name}"`,
      `[AUTH] Verified access token for repository owner: ${repo.owner}`,
      `[QUBE] Initializing workspace instance "${finalQubeName}"`,
    ]);

    // Progressive visual telemetry interval
    const progressInterval = setInterval(() => {
      setImportProgress((prev) => {
        const next = Math.min(prev + Math.floor(Math.random() * 8 + 6), 94);
        const stepIdx = Math.min(Math.floor((next / 100) * IMPORT_STEPS.length), IMPORT_STEPS.length - 1);
        setImportStepIndex(stepIdx);

        if (next > 30 && prev <= 30) {
          setTerminalLogs((l) => [
            ...l,
            `[DOCKER] Spawning isolated runtime container sandbox...`,
            `[GIT] Checkout target branch: ${repo.default_branch || 'main'}`,
          ]);
        }
        if (next > 60 && prev <= 60) {
          setTerminalLogs((l) => [
            ...l,
            `[WEBHOOK] Registering event listeners: push, pull_request`,
            `[SECURITY] Mounting Semgrep, Gitleaks, and Trivy engines...`,
          ]);
        }
        if (next > 80 && prev <= 80) {
          setTerminalLogs((l) => [
            ...l,
            `[AI-CORE] Connecting JQube Neural Remediation matrix...`,
            `[STATUS] Synchronizing database catalog for "${finalQubeName}"...`,
          ]);
        }
        return next;
      });
    }, 280);

    try {
      const qube = await qubeService.importRepository(repo, finalQubeName);
      setCreatedQube(qube);
      clearInterval(progressInterval);
      setImportProgress(100);
      setTerminalLogs((l) => [
        ...l,
        `[SUCCESS] Qube "${finalQubeName}" provisioned and secured!`,
      ]);

      setTimeout(() => {
        setStep('success');
        setImporting(false);
        toast.success(`Security Qube "${finalQubeName}" created successfully!`);
      }, 700);
    } catch (err) {
      clearInterval(progressInterval);
      setImporting(false);
      setStep('select');
      toast.error('Failed to create Qube. Ensure backend service is reachable.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full pt-2 sm:pt-4 text-white relative">
      {/* Background Cyber Ambient Glows */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-[#FF3B3B]/[0.03] rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="absolute inset-0 bg-[radial-gradient(#FF3B3B_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.025] pointer-events-none -z-10" />

      {/* ─── Step 1: Select Repository ────────────────────────────────────── */}
      {step === 'select' && (
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 min-h-[600px]">
          {/* Left Column: Repository Browser */}
          <div className="w-full lg:w-[62%] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                  <PackagePlus className="w-5 h-5 text-[#FF3B3B]" />
                  Import Git Repository
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Connect your GitHub projects to launch real-time DevSecOps scanners.
                </p>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#121620] border border-white/[0.08] text-xs font-mono text-zinc-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>GitHub Connected</span>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <div className="flex items-center px-3 py-1.5 bg-[#0D1017] border border-white/[0.08] rounded-xl text-white text-xs w-full sm:w-44 shrink-0 font-mono">
                {githubProfile?.avatarUrl && (
                  <img
                    src={githubProfile.avatarUrl}
                    alt={user?.name || 'account'}
                    className="w-5 h-5 rounded-md mr-2"
                  />
                )}
                <span className="truncate font-semibold text-zinc-200">
                  {user?.username || 'Authenticated'}
                </span>
              </div>

              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by repository name, owner or topic..."
                  className="w-full pl-9 pr-4 py-2 bg-[#0D1017] border border-white/[0.08] rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF3B3B]/50 transition-all font-mono"
                />
              </div>

              <button
                onClick={loadRepos}
                disabled={loadingRepos}
                className="px-3 py-2 rounded-xl bg-[#121620] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-[#FF3B3B]/30 transition-all flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                title="Refresh Repositories"
              >
                <RefreshCw className={`w-4 h-4 ${loadingRepos ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Repositories Container (Less round: rounded-xl) */}
            <div className="flex-1 border border-white/[0.08] rounded-xl bg-[#090C12] p-3 overflow-y-auto custom-scrollbar relative shadow-xl min-h-[420px]">
              {loadingRepos && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#090C12]/90 backdrop-blur-sm z-10 rounded-xl">
                  <div className="flex flex-col items-center">
                    <div className="w-8 h-8 border-2 border-t-[#FF3B3B] border-r-transparent border-b-[#FF3B3B]/30 border-l-transparent rounded-full animate-spin mb-3" />
                    <p className="text-xs font-mono text-zinc-400">Querying GitHub API...</p>
                  </div>
                </div>
              )}

              {!loadingRepos && repoError && (
                <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
                  <AlertCircle className="w-8 h-8 text-[#FF3B3B]" />
                  <p className="text-xs font-semibold text-white">{repoError}</p>
                  <button
                    onClick={loadRepos}
                    className="px-3 py-1.5 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-xs font-mono font-bold text-[#FF3B3B]"
                  >
                    Retry
                  </button>
                </div>
              )}

              {!loadingRepos && !repoError && filteredRepos.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
                  <Package className="w-8 h-8 text-zinc-600" />
                  <p className="text-sm font-semibold text-white">No repositories found</p>
                  <p className="text-xs text-zinc-500">
                    Try adjusting your search query or verify imported repositories.
                  </p>
                </div>
              )}

              {!loadingRepos && !repoError && (
                <>
                  {filteredRepos.slice(0, visibleCount).map((repo) => (
                    <RepoListItem
                      key={repo.id}
                      repo={repo}
                      onSelect={(r) => setConfiguringRepo(r)}
                      importing={importing}
                      githubProfile={githubProfile}
                    />
                  ))}

                  {filteredRepos.length > visibleCount && (
                    <div className="flex justify-center mt-4 mb-2">
                      <button
                        onClick={() => setVisibleCount((prev) => prev + 6)}
                        className="px-6 py-2 cursor-pointer w-full rounded-lg bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:border-[#FF3B3B]/60 text-zinc-300 hover:text-white transition-all text-xs font-mono font-bold uppercase tracking-wider"
                      >
                        Load More Repositories ({filteredRepos.length - visibleCount} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right Column: Platform Specifications & Telemetry Card */}
          <div className="w-full lg:w-[38%] flex flex-col rounded-xl border border-white/[0.08] bg-[#0C0F17] p-5 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-40 h-40 bg-[#FF3B3B]/[0.05] rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-white/[0.06]">
              <span className="p-1.5 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/25 text-[#FF3B3B]">
                <SiVultr className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                  JQube Workspace Core
                </h3>
                <p className="text-[10px] text-zinc-400">Enterprise Security Architecture</p>
              </div>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-3 rounded-lg bg-[#121620] border border-white/[0.06]">
                <span className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Public Repos
                </span>
                <span className="text-2xl font-mono font-black text-white">{repoStats.public}</span>
              </div>
              <div className="p-3 rounded-lg bg-[#121620] border border-white/[0.06]">
                <span className="text-[10px] font-mono font-bold uppercase text-zinc-400 block mb-1">
                  Private Repos
                </span>
                <span className="text-2xl font-mono font-black text-[#FF3B3B]">{repoStats.private}</span>
              </div>
            </div>

            {/* Feature Highlights */}
            <div className="space-y-3 font-sans">
              <div className="p-3.5 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30  hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 transition-all duration-300  border border-[#FF3B3B]/30 rounded-lg bg-[#121620]/60">
                <div className="flex items-center gap-2 mb-1">
                  <FaDocker className="w-4 h-4 text-[#FF3B3B]" />
                  <h4 className="text-sm font-mono uppercase tracking-wider font-bold text-white">Docker Isolated Sandbox</h4>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Every Qube gets an isolated filesystem container to check out code safely without exposing credentials.
                </p>
              </div>

              <div className="p-3.5 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30  hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 transition-all duration-300  border border-[#FF3B3B]/30 rounded-lg bg-[#121620]/60">
                <div className="flex items-center gap-2 mb-1">
                  <SiWpengine className="w-4 h-4 text-[#FF3B3B]" />
                  <h4 className="text-sm font-mono uppercase tracking-wider font-bold text-white">Triple Engine Scanners</h4>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Automated parallel execution of Semgrep SAST, Gitleaks secrets detection, and Trivy dependency CVE scanners.
                </p>
              </div>

              <div className="p-3.5 bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30  hover:bg-[#FF3B3B]/10 hover:border-[#FF3B3B]/60 transition-all duration-300  border border-[#FF3B3B]/30 rounded-lg bg-[#121620]/60">
                <div className="flex items-center gap-2 mb-1">
                  <Brain className="w-4 h-4 text-[#FF3B3B]" />
                  <h4 className="text-sm font-bold font-mono uppercase tracking-wider text-white">Neural AI Remediation</h4>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Detected vulnerabilities are automatically parsed with contextual code snippets and 1-click AI patch generation.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Step 2: 3D Isometric Qube Creation Loader (Special Effect) ─── */}
      <AnimatePresence mode="wait">
        {step === 'importing' && (
          <motion.div
            key="importing"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="flex items-center justify-center min-h-[620px] py-8"
          >
            <div className="bg-[#090C12] border border-white/[0.08] p-6 sm:p-8 rounded-xl shadow-2xl relative overflow-hidden text-center max-w-2xl w-full flex flex-col items-center">
              {/* Corner Cyber Brackets */}
              <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
              <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#FF3B3B] pointer-events-none" />
              <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#FF3B3B] pointer-events-none" />
              <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#FF3B3B] pointer-events-none" />

              {/* Top Status Pill */}
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-[#FF3B3B] text-[10px] font-mono font-bold uppercase tracking-wider mb-6 shadow-[0_0_15px_rgba(255,59,59,0.2)]">
                <span className="w-2 h-2 rounded-full bg-[#FF3B3B] animate-ping" />
                <span>PROVISIONING DEVSECOPS SANDBOX</span>
              </div>

              {/* 3D Isometric Cube Container with Orbit Rings */}
              <div className="relative w-44 h-44 my-2 flex items-center justify-center">
                {/* Outer Rotating Ring (Slow) */}
                <div
                  className="absolute inset-0 rounded-full border-2 border-red-950/40 border-t-[#FF3B3B] border-b-[#FF3B3B] animate-spin pointer-events-none"
                  style={{ animationDuration: '6s' }}
                />
                {/* Inner Rotating Ring (Fast, Reverse) */}
                <div
                  className="absolute inset-3 rounded-full border border-dashed border-red-500/30 animate-spin pointer-events-none"
                  style={{ animationDuration: '3s', animationDirection: 'reverse' }}
                />
                {/* GSAP 3D Morphing Isometric Cube Component */}
                <div className="scale-75 select-none pointer-events-none">
                  <CubeLoader />
                </div>
              </div>

              {/* Title & Target Repo */}
              <h3 className="text-xl font-black text-white tracking-tight mt-4 font-sans">
                Initializing Qube: <span className="text-[#FF3B3B]">{importedRepoName}</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1 font-mono">
                {IMPORT_STEPS[importStepIndex]?.label} — {IMPORT_STEPS[importStepIndex]?.desc}
              </p>

              {/* Progress Bar & Percentage */}
              <div className="w-full max-w-md mt-6">
                <div className="flex items-center justify-between text-xs font-mono font-bold mb-1.5">
                  <span className="text-zinc-400">Sandbox Pipeline Setup</span>
                  <span className="text-[#FF3B3B]">{importProgress}%</span>
                </div>
                <div className="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden border border-white/[0.06]">
                  <div
                    className="h-full bg-gradient-to-r from-red-700 via-[#FF3B3B] to-emerald-400 transition-all duration-300"
                    style={{ width: `${importProgress}%` }}
                  />
                </div>
              </div>

              {/* Live Terminal Output Box (Fixed height inset terminal) */}
              <div className="w-full max-w-lg mt-6 rounded-lg bg-[#020408] border border-white/[0.08] p-3 text-left font-mono text-[11px] h-28 overflow-hidden flex flex-col justify-end select-none">
                <div className="space-y-1">
                  {terminalLogs.slice(-4).map((line, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-zinc-300">
                      <span className="text-[#FF3B3B] font-bold">&gt;</span>
                      <span className="truncate">{line}</span>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-[#FF3B3B]">
                    <span className="font-bold">&gt;</span>
                    <span className="animate-pulse">_</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ─── Step 3: Success Screen (Open Futuristic DevSecOps HUD — No Boxed BG) ─── */}
        {step === 'success' && (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className="flex flex-col items-center justify-center min-h-[640px] py-12 px-4 text-center relative overflow-visible"
          >
            {/* Ambient Background Glow Effects — Pure Atmospheric, No Div Box */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] bg-gradient-to-tr from-emerald-500/10 via-[#FF3B3B]/10 to-transparent rounded-full blur-3xl pointer-events-none -z-10" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-emerald-500/[0.07] rounded-full blur-2xl pointer-events-none -z-10 animate-pulse" />

            {/* Glowing Hero Icon with Orbital Pulse Rings */}
            <div className="relative mb-6">
              {/* Concentric Decorative Rings */}
              <div className="absolute -inset-4 rounded-full border border-dashed border-emerald-500/20 animate-spin pointer-events-none" style={{ animationDuration: '14s' }} />
              <div className="absolute -inset-8 rounded-full border border-emerald-500/10 pointer-events-none" />

              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 240, damping: 16 }}
                className="relative inline-flex p-4 rounded-2xl bg-gradient-to-b from-emerald-500/20 to-emerald-950/30 border border-emerald-500/40 text-emerald-400 shadow-[0_0_35px_rgba(16,185,129,0.3)] backdrop-blur-sm"
              >
                <CheckCircle2 className="w-12 h-12" />
              </motion.div>
            </div>

            {/* Status Pill */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[10px] font-mono font-bold uppercase tracking-wider mb-3 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>SECURITY QUBE ACTIVATED</span>
            </motion.div>

            {/* Main Headline */}
            <motion.h2
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-3xl sm:text-4xl font-black text-white tracking-tight mb-2 font-sans"
            >
              Security Qube Created
            </motion.h2>

            {/* Subtitle with Custom Qube Name */}
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="text-sm text-zinc-400 max-w-lg leading-relaxed mb-6 font-mono"
            >
              <span className="text-[#FF3B3B] font-bold">"{importedRepoName}"</span> is officially provisioned in your DevSecOps pipeline with real-time Docker sandbox isolation.
            </motion.p>

            {/* Floating Telemetry Chips — No Boxed Container */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="flex flex-wrap items-center justify-center gap-2.5 max-w-xl mb-8"
            >
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.08] text-zinc-300 text-xs font-mono">
                <FaDocker className="w-3.5 h-3.5 text-[#FF3B3B]" />
                <span>Docker Sandbox Ready</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.08] text-zinc-300 text-xs font-mono">
                <SiWpengine className="w-3.5 h-3.5 text-blue-400" />
                <span>SAST + Secrets + SCA Mounted</span>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.08] text-zinc-300 text-xs font-mono">
                <Brain className="w-3.5 h-3.5 text-purple-400" />
                <span>Neural AI Enabled</span>
              </div>
            </motion.div>

            {/* Action Buttons — Matching User's Cyber Aesthetic */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-md"
            >
              <button
                onClick={() => {
                  if (createdQube) {
                    navigate(`/scan-qube/${createdQube.id}`, {
                      state: { qube: createdQube, autoStart: true },
                    });
                  } else {
                    navigate('/scan-qube');
                  }
                }}
                className="w-full sm:flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(255,59,59,0.35)] flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Run Scan Now</span>
              </button>

              <button
                onClick={() => navigate('/manage-qube')}
                className="w-full sm:flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:bg-[#FF3B3B]/25 hover:border-[#FF3B3B]/60 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <SiVultr className="w-3.5 h-3.5 text-[#FF3B3B]" />
                <span>Manage Qubes</span>
              </button>
            </motion.div>

            {/* Return / Reset Button */}
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.4 }}
              onClick={() => {
                setStep('select');
                setImporting(false);
                loadRepos();
              }}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white mt-7 transition-colors font-mono cursor-pointer group"
            >
              <RefreshCw className="w-3 h-3 group-hover:rotate-180 transition-transform duration-300" />
              <span className="underline underline-offset-4">Import another GitHub repository</span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Configure Qube Modal: Accept custom name, lock other pre-fetched repo info */}
      <AnimatePresence>
        {configuringRepo && (
          <ConfigureQubeModal
            repo={configuringRepo}
            onConfirm={(r, name) => {
              setConfiguringRepo(null);
              handleImport(r, name);
            }}
            onClose={() => setConfiguringRepo(null)}
            importing={importing}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

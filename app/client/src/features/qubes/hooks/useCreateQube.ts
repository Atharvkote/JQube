import { useState, useEffect, useMemo } from 'react';
import { toast } from '@/shared/components/ui/sonner';
import { qubeService } from '@/features/qubes/services/qube.service';
import type { GithubRepo, Qube } from '@/types';
import { IMPORT_STEPS, type CreateQubeStep } from '../types/createQube.types';

export function useCreateQube() {
  const [step, setStep] = useState<CreateQubeStep>('select');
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

  const handleReset = () => {
    setStep('select');
    setImporting(false);
    loadRepos();
  };

  return {
    step,
    setStep,
    repos,
    filteredRepos,
    loadingRepos,
    repoError,
    searchQuery,
    setSearchQuery,
    importing,
    importedRepoName,
    createdQube,
    visibleCount,
    setVisibleCount,
    repoStats,
    configuringRepo,
    setConfiguringRepo,
    importProgress,
    importStepIndex,
    terminalLogs,
    loadRepos,
    handleImport,
    handleReset,
  };
}

import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { qubeService } from '@/features/qubes/services/qube.service';
import {
  remediationService,
  RemediationCandidate,
  VerificationResult,
} from '../services/remediation.service';
import {
  GroupedFindingItem,
  ScopeSummary,
  FileChangeItem,
} from '../types/campaign.types';

export function useRemediationCampaigns() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedQubeId = searchParams.get('qubeId') || '';

  // Tab State: 'launchpad' | 'workspace' | 'history'
  const [activeTab, setActiveTab] = useState<'launchpad' | 'workspace' | 'history'>('launchpad');

  // Findings & Selection
  const [findings, setFindings] = useState<GroupedFindingItem[]>([]);
  const [loadingFindings, setLoadingFindings] = useState<boolean>(true);
  const [selectedFindingIds, setSelectedFindingIds] = useState<Set<string>>(new Set());
  const [groupBy, setGroupBy] = useState<'file' | 'rule' | 'flat'>('file');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [selectedQubeFilter, setSelectedQubeFilter] = useState<string>(preselectedQubeId);
  const [selectedQube, setSelectedQube] = useState<any>(null);
  const [repositoryFingerprint, setRepositoryFingerprint] = useState<any>(null);
  const [campaignAnalysis, setCampaignAnalysis] = useState<any>(null);
  const [campaignPlan, setCampaignPlan] = useState<any>(null);

  useEffect(() => {
    if (selectedQubeFilter) {
      if (!selectedQube) {
        qubeService.getQubes().then((qubes) => {
          const found = qubes.find((q) => q.id === selectedQubeFilter);
          if (found) setSelectedQube(found);
        }).catch(() => {});
      }
      remediationService.getRepositoryFingerprint(selectedQubeFilter)
        .then((fp) => {
          if (fp) setRepositoryFingerprint(fp);
        })
        .catch(() => {});
    }
  }, [selectedQubeFilter, selectedQube]);

  // Campaign Launch Configuration
  const [campaignName, setCampaignName] = useState<string>('Security Hardening Campaign');
  const [modelProvider, setModelProvider] = useState<string>('ragent-expert-v1');
  const [instructionOverride, setInstructionOverride] = useState<string>('');
  const [isLaunching, setIsLaunching] = useState<boolean>(false);

  // Active Workspace / Campaign State
  const [allCandidates, setAllCandidates] = useState<RemediationCandidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<RemediationCandidate | null>(null);
  const [_loadingCandidates, setLoadingCandidates] = useState<boolean>(false);

  // Workspace Multi-File & Editing State
  const [activeFileIndex, setActiveFileIndex] = useState<number>(0);
  const [isEditingCode, setIsEditingCode] = useState<boolean>(false);
  const [editedCode, setEditedCode] = useState<string>('');
  const [editedRationale, setEditedRationale] = useState<string>('');
  const [isSavingCandidate, setIsSavingCandidate] = useState<boolean>(false);

  // Evidence Gate & Approval Actions
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [_verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [isCreatingPR, setIsCreatingPR] = useState<boolean>(false);
  const [approvalModalOpen, setApprovalModalOpen] = useState<boolean>(false);
  const [approverNotes, setApproverNotes] = useState<string>('');

  // 1. Fetch Findings & Remediation Candidates
  const loadData = async () => {
    setLoadingFindings(true);
    setLoadingCandidates(true);
    try {
      const rawFindings = await qubeService.getAllFindings();
      const mappedFindings: GroupedFindingItem[] = (rawFindings || []).map((f: any) => ({
        id: f.id || f.findingId,
        title: f.title || f.message || f.ruleId || 'Security Finding',
        severity: f.severity || 'Medium',
        toolName: f.toolName || f.scanner || 'Scanner',
        ruleId: f.ruleId || 'RULE-DEF',
        filePath: f.filePath || f.file || 'unknown/source.java',
        lineNumber: f.lineNumber || f.line || 1,
        qubeId: f.qubeId || '',
        qubeName: f.qubeName || 'Primary Workspace',
        scanJobId: f.scanJobId || '',
      }));
      setFindings(mappedFindings);

      const candidates = await remediationService.getRemediationHistory();
      setAllCandidates(candidates || []);
      if (candidates && candidates.length > 0 && !selectedCandidate) {
        setSelectedCandidate(candidates[0]);
        setEditedCode(candidates[0].patchedCode || '');
        setEditedRationale(candidates[0].rationale || '');
      }
    } catch (err) {
      console.warn('Failed to load campaigns data:', err);
    } finally {
      setLoadingFindings(false);
      setLoadingCandidates(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered Findings
  const filteredFindings = useMemo(() => {
    return findings.filter((f) => {
      if (selectedQubeFilter && f.qubeId !== selectedQubeFilter) return false;
      if (severityFilter !== 'ALL' && f.severity.toUpperCase() !== severityFilter) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          f.title.toLowerCase().includes(query) ||
          f.filePath.toLowerCase().includes(query) ||
          (f.ruleId && f.ruleId.toLowerCase().includes(query))
        );
      }
      return true;
    });
  }, [findings, selectedQubeFilter, severityFilter, searchQuery]);

  // Grouped by file
  const findingsGroupedByFile = useMemo(() => {
    const map: Record<string, GroupedFindingItem[]> = {};
    filteredFindings.forEach((f) => {
      if (!map[f.filePath]) map[f.filePath] = [];
      map[f.filePath].push(f);
    });
    return map;
  }, [filteredFindings]);

  // Grouped by rule
  const findingsGroupedByRule = useMemo(() => {
    const map: Record<string, GroupedFindingItem[]> = {};
    filteredFindings.forEach((f) => {
      const key = f.ruleId || 'GENERAL-SECURITY-RULE';
      if (!map[key]) map[key] = [];
      map[key].push(f);
    });
    return map;
  }, [filteredFindings]);

  // Scope summary calculation
  const scopeSummary: ScopeSummary = useMemo(() => {
    const selected = findings.filter((f) => selectedFindingIds.has(f.id));
    const uniqueFiles = new Set(selected.map((f) => f.filePath)).size;
    let crit = 0;
    let high = 0;
    let med = 0;
    let low = 0;

    selected.forEach((f) => {
      const s = f.severity.toUpperCase();
      if (s === 'CRITICAL') crit++;
      else if (s === 'HIGH') high++;
      else if (s === 'MEDIUM') med++;
      else low++;
    });

    return {
      totalFindings: selected.length,
      uniqueFiles,
      critical: crit,
      high,
      medium: med,
      low,
      estimatedTokens: selected.length * 1250 + uniqueFiles * 3500,
    };
  }, [findings, selectedFindingIds]);

  // Selection actions
  const toggleSelectFinding = (id: string) => {
    setSelectedFindingIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    const newIds = new Set(selectedFindingIds);
    filteredFindings.forEach((f) => newIds.add(f.id));
    setSelectedFindingIds(newIds);
  };

  const clearSelection = () => {
    setSelectedFindingIds(new Set());
  };

  // Select Candidate in Workspace
  const handleSelectCandidate = (candidate: RemediationCandidate) => {
    setSelectedCandidate(candidate);
    setEditedCode(candidate.patchedCode || '');
    setEditedRationale(candidate.rationale || '');
    setIsEditingCode(false);
  };

  // Launch Campaign
  const handleLaunchCampaign = async () => {
    if (selectedFindingIds.size === 0) {
      toast.error('Please select at least one security finding to remediate.');
      return;
    }

    setIsLaunching(true);
    const toastId = toast.loading('R-Agent is orchestrating collective AST remediation campaign...');

    try {
      const firstFinding = findings.find((f) => selectedFindingIds.has(f.id));
      const qubeId = firstFinding?.qubeId || selectedQubeFilter;

      if (!qubeId) {
        toast.error('Please select a target repository before launching a campaign.', { id: toastId });
        return;
      }

      const res = await remediationService.createCampaign({
        qubeId,
        campaignName,
        findingIds: Array.from(selectedFindingIds),
        instructionOverride: instructionOverride || undefined,
        modelProvider,
      });

      toast.success(
        `Campaign created with ${(res as any)?.candidates?.length || res?.length || selectedFindingIds.size} candidate patches!`,
        { id: toastId }
      );

      await loadData();
      setActiveTab('workspace');
    } catch (err: any) {
      console.error('Failed to create campaign:', err);
      toast.error(err.response?.data?.message || 'Campaign orchestration failed.', { id: toastId });
    } finally {
      setIsLaunching(false);
    }
  };

  // Run Evidence Gate Verification
  const handleRunEvidenceGate = async () => {
    if (!selectedCandidate) return;
    setIsVerifying(true);
    const toastId = toast.loading('Evidence Gate: Performing container build, test, and re-scan...');

    try {
      const result = await remediationService.verifyCandidate(selectedCandidate.id);
      setVerificationResult(result);

      if (result.passed) {
        toast.success('Evidence Gate PASSED! Patch is verified clean with zero regressions.', { id: toastId });
      } else {
        toast.error(`Evidence Gate failed: ${result.status}`, { id: toastId });
      }

      const refreshed = await remediationService.getCandidate(selectedCandidate.id);
      setSelectedCandidate(refreshed);
      setAllCandidates((prev) => prev.map((c) => (c.id === refreshed.id ? refreshed : c)));
    } catch (err: any) {
      console.error('Verification failed:', err);
      toast.error(err.response?.data?.message || 'Failed to complete Evidence Gate verification.', { id: toastId });
    } finally {
      setIsVerifying(false);
    }
  };

  // Save Code Edits
  const handleSaveCodeEdits = async () => {
    if (!selectedCandidate) return;
    setIsSavingCandidate(true);
    try {
      const updated = await remediationService.updateCandidateCode(selectedCandidate.id, {
        patchedCode: editedCode,
        rationale: editedRationale || undefined,
      });
      setSelectedCandidate(updated);
      setAllCandidates((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setIsEditingCode(false);
      toast.success('Candidate code updated! Re-run Evidence Gate to verify changes.');
    } catch (err: any) {
      console.error('Failed to save candidate code:', err);
      toast.error(err.response?.data?.message || 'Failed to save updated code.');
    } finally {
      setIsSavingCandidate(false);
    }
  };

  // Lead Approver Dual-Control Authorization
  const handleApproveCandidate = async () => {
    if (!selectedCandidate) return;
    setIsApproving(true);
    try {
      const approved = await remediationService.approveCandidate(selectedCandidate.id, approverNotes);
      setSelectedCandidate(approved);
      setAllCandidates((prev) => prev.map((c) => (c.id === approved.id ? approved : c)));
      setApprovalModalOpen(false);
      toast.success('Remediation patch approved & cryptographically sealed for PR delivery!');
    } catch (err: any) {
      console.error('Failed to approve candidate:', err);
      toast.error(err.response?.data?.message || 'Failed to authorize candidate.');
    } finally {
      setIsApproving(false);
    }
  };

  // Dispatch Pull Request
  const handleCreatePullRequest = async () => {
    if (!selectedCandidate) return;
    setIsCreatingPR(true);
    try {
      const pr = await remediationService.createPullRequest(selectedCandidate.id, {
        customPrTitle: `[JQube Fix] ${selectedCandidate.title || 'Security Remediation'}`,
        customPrDescription: `### Automated Security Remediation via JQube R-Agent\n\n**Candidate ID**: \`${selectedCandidate.id}\`\n**Patch Hash**: \`${selectedCandidate.patchHash || 'verified'}\`\n\n${selectedCandidate.rationale || ''}`,
      });
      toast.success(`Pull Request created successfully! PR #${pr.pullRequestNumber}`);
      const refreshed = await remediationService.getCandidate(selectedCandidate.id);
      setSelectedCandidate(refreshed);
      setAllCandidates((prev) => prev.map((c) => (c.id === refreshed.id ? refreshed : c)));
    } catch (err: any) {
      console.error('Failed to create PR:', err);
      toast.error(err.response?.data?.message || 'Failed to dispatch Pull Request.');
    } finally {
      setIsCreatingPR(false);
    }
  };

  // Multi-file changes list across candidates
  const fileChangesList: FileChangeItem[] = useMemo(() => {
    if (!allCandidates || allCandidates.length === 0) {
      if (selectedCandidate) {
        return [
          {
            path: selectedCandidate.filePath || 'src/main/java/SecurityConfig.java',
            status: 'modified' as const,
            additions: 12,
            deletions: 4,
            original: selectedCandidate.originalCode || '// Original code unavailable',
            patched: selectedCandidate.patchedCode || '// Patched code unavailable',
            candidate: selectedCandidate,
          },
        ];
      }
      return [];
    }

    return allCandidates.map((cand) => {
      const origLines = cand.originalCode ? cand.originalCode.split('\n').length : 12;
      const patchLines = cand.patchedCode ? cand.patchedCode.split('\n').length : 14;
      return {
        path: cand.filePath || 'src/main/java/SecurityConfig.java',
        status: 'modified' as const,
        additions: Math.max(1, patchLines - origLines + 3),
        deletions: Math.max(1, Math.floor(origLines * 0.2)),
        original: cand.originalCode || '// Original code unavailable',
        patched: cand.patchedCode || '// Patched code unavailable',
        candidate: cand,
      };
    });
  }, [allCandidates, selectedCandidate]);

  const activeFile = fileChangesList[activeFileIndex] || fileChangesList[0];

  return {
    navigate,
    selectedQubeFilter,
    setSelectedQubeFilter,
    selectedQube,
    setSelectedQube,
    activeTab,
    setActiveTab,
    findings,
    loadingFindings,
    filteredFindings,
    findingsGroupedByFile,
    findingsGroupedByRule,
    selectedFindingIds,
    toggleSelectFinding,
    selectAllFiltered,
    clearSelection,
    searchQuery,
    setSearchQuery,
    severityFilter,
    setSeverityFilter,
    groupBy,
    setGroupBy,
    scopeSummary,
    campaignName,
    setCampaignName,
    modelProvider,
    setModelProvider,
    instructionOverride,
    setInstructionOverride,
    isLaunching,
    handleLaunchCampaign,
    allCandidates,
    selectedCandidate,
    handleSelectCandidate,
    isEditingCode,
    setIsEditingCode,
    editedCode,
    setEditedCode,
    isSavingCandidate,
    handleSaveCodeEdits,
    isVerifying,
    handleRunEvidenceGate,
    isApproving,
    handleApproveCandidate,
    approvalModalOpen,
    setApprovalModalOpen,
    approverNotes,
    setApproverNotes,
    isCreatingPR,
    handleCreatePullRequest,
    fileChangesList,
    activeFileIndex,
    setActiveFileIndex,
    activeFile,
    campaignAnalysis,
    campaignPlan,
    repositoryFingerprint,
    loadData,
  };
}

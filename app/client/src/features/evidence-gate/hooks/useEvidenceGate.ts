import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  remediationService,
  type RemediationCandidate,
  type VerificationRun,
} from '@/features/remediation/services/remediation.service';

export function useEvidenceGate() {
  const { id: paramCandidateId } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  const [candidates, setCandidates] = useState<RemediationCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [verificationRun, setVerificationRun] = useState<VerificationRun | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [approvalNotes, setApprovalNotes] = useState<string>('');
  const [showApprovalModal, setShowApprovalModal] = useState<boolean>(false);

  const [activeConsoleTab, setActiveConsoleTab] = useState<'logs' | 'diff' | 'certificate' | 'policy'>('logs');
  const [selectedCheckId, setSelectedCheckId] = useState<string>('check-1');
  const [logFilter, setLogFilter] = useState<string>('');

  const loadCandidates = async () => {
    setLoading(true);
    try {
      const data = await remediationService.getRemediationHistory();
      setCandidates(data || []);

      if (data && data.length > 0) {
        const targetId =
          paramCandidateId && data.some((c) => c.id === paramCandidateId)
            ? paramCandidateId
            : selectedCandidateId && data.some((c) => c.id === selectedCandidateId)
            ? selectedCandidateId
            : data[0].id;
        setSelectedCandidateId(targetId);
      }
    } catch (err) {
      console.warn('Failed to load remediation candidates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCandidates();
  }, [paramCandidateId]);

  const selectedCandidate = useMemo(() => {
    return candidates.find((c) => c.id === selectedCandidateId) || candidates[0] || null;
  }, [candidates, selectedCandidateId]);

  const isVerified = selectedCandidate?.verificationStatus === 'PASSED';
  const isApproved = selectedCandidate?.approved || false;

  useEffect(() => {
    if (!selectedCandidateId) return;

    let isPolling = true;

    async function fetchVerification() {
      try {
        const run = await remediationService.getLatestVerification(selectedCandidateId);
        if (isPolling) setVerificationRun(run);
      } catch (err) {
        console.warn('No verification run found for candidate:', err);
        if (isPolling) setVerificationRun(null);
      }
    }
    fetchVerification();

    const candidate = candidates.find((c) => c.id === selectedCandidateId);
    if (candidate?.verificationStatus === 'RUNNING' || isVerifying) {
      const intervalId = setInterval(async () => {
        await fetchVerification();
        const data = await remediationService.getRemediationHistory();
        if (isPolling && data) {
          setCandidates(data);
          const current = data.find((c) => c.id === selectedCandidateId);
          if (current && current.verificationStatus !== 'RUNNING') {
            setIsVerifying(false);
          }
        }
      }, 2500);

      return () => {
        isPolling = false;
        clearInterval(intervalId);
      };
    }

    return () => {
      isPolling = false;
    };
  }, [selectedCandidateId, selectedCandidate?.verificationStatus, isVerifying]);

  const handleRunVerification = async () => {
    if (!selectedCandidate) return;
    setIsVerifying(true);
    toast.loading('Running Evidence Gate verification pipeline on repository commit...', { id: 'evidence-verify' });
    try {
      const result = await remediationService.verifyCandidate(selectedCandidate.id);
      const isPass = result?.passed || result?.status === 'PASSED';
      const updatedRun = await remediationService.getLatestVerification(selectedCandidate.id);
      setVerificationRun(updatedRun);
      await loadCandidates();

      if (isPass) {
        toast.success('Evidence Gate verification PASSED! Cryptographic seal generated.', { id: 'evidence-verify' });
      } else {
        toast.warning(`Evidence Gate verification finished with status: ${result?.status || 'FAILED'}. Inspect logs.`, { id: 'evidence-verify' });
      }
    } catch (err: any) {
      console.error('Verification failed:', err);
      toast.error(err?.response?.data?.message || 'Verification pipeline encountered an issue. See logs.', { id: 'evidence-verify' });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedCandidate) return;
    setIsApproving(true);
    try {
      await remediationService.approveCandidate(selectedCandidate.id, approvalNotes);
      toast.success('Remediation patch approved! Ready for automated GitHub delivery.');
      setShowApprovalModal(false);
      setApprovalNotes('');
      loadCandidates();
    } catch (err: any) {
      console.error('Approval failed:', err);
      toast.error(err?.response?.data?.message || 'Cannot approve candidate without passing Evidence Gate.');
    } finally {
      setIsApproving(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    toast.success(`Copied ${label} to clipboard`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const verificationLogLines = useMemo(() => {
    if (selectedCandidate?.verificationLogs && selectedCandidate.verificationLogs.trim().length > 0) {
      return selectedCandidate.verificationLogs.split('\n').filter((l) => l.trim().length > 0);
    }

    if (verificationRun?.evidenceList && verificationRun.evidenceList.length > 0) {
      const lines: string[] = [
        `[${verificationRun.startedAt || new Date().toISOString()}] [EVIDENCE-GATE] Initializing verification pipeline for candidate #${selectedCandidate?.id?.substring(0, 8) || 'N/A'}`,
        `[${verificationRun.startedAt || new Date().toISOString()}] [REVISION] Policy engine: ${verificationRun.policyVersion || 'v1.0.0'} | Base Commit: ${verificationRun.baseCommitSha || selectedCandidate?.baseCommitSha || 'HEAD'}`,
        `[${verificationRun.startedAt || new Date().toISOString()}] [TARGET] Target file: ${selectedCandidate?.filePath || 'source file'} | Hash: ${selectedCandidate?.patchHash || verificationRun.patchHash || 'N/A'}`,
      ];

      verificationRun.evidenceList.forEach((ev) => {
        lines.push(
          `[${ev.startedAt || new Date().toISOString()}] [${ev.checkType}] Tool: ${ev.toolName || 'validator'} | Command: ${ev.command || 'internal'} | Exit: ${ev.exitCode ?? 0} (${ev.durationMs ?? 0}ms) -> [${ev.status}]`
        );
        if (ev.outputExcerpt && ev.outputExcerpt.trim().length > 0) {
          lines.push(`[${ev.completedAt || new Date().toISOString()}] [${ev.checkType}] Output: ${ev.outputExcerpt.trim()}`);
        }
      });

      lines.push(
        `[${verificationRun.completedAt || new Date().toISOString()}] [POLICY_DECISION] Final verdict: ${verificationRun.status} | Policy decision: ${verificationRun.policyDecision} ${verificationRun.policyDecisionReason ? `(${verificationRun.policyDecisionReason})` : ''}`
      );
      if (verificationRun.evidenceChecksum) {
        lines.push(
          `[${verificationRun.completedAt || new Date().toISOString()}] [CRYPTOGRAPHIC_SEAL] SHA-256 Evidence Seal: ${verificationRun.evidenceChecksum}`
        );
      }
      return lines;
    }

    const candidateIdShort = selectedCandidate?.id ? `#${selectedCandidate.id.substring(0, 8)}` : '';
    const targetFile = selectedCandidate?.filePath || 'workspace file';
    const status = selectedCandidate?.verificationStatus || 'NOT_RUN';

    return [
      `[${new Date().toISOString()}] [EVIDENCE-GATE] Candidate patch ${candidateIdShort} registered. Target: ${targetFile}`,
      `[${new Date().toISOString()}] [EVIDENCE-GATE] Current verification status: ${status}`,
      `[${new Date().toISOString()}] [EVIDENCE-GATE] Awaiting execution of isolated sandbox verification pipeline.`,
      `[${new Date().toISOString()}] [EVIDENCE-GATE] Click 'Run 4-Stage Verification' above to trigger syntax, build, regression, and security rescanning.`,
    ];
  }, [selectedCandidate, verificationRun]);

  const filteredLogs = useMemo(() => {
    if (!logFilter) return verificationLogLines;
    const q = logFilter.toLowerCase();
    return verificationLogLines.filter((l) => l.toLowerCase().includes(q));
  }, [verificationLogLines, logFilter]);

  const verificationChecks = useMemo(() => {
    if (verificationRun?.evidenceList && verificationRun.evidenceList.length > 0) {
      const titleMap: Record<string, string> = {
        SYNTAX_SCOPE: 'Patch Syntax & AST Scope Invariants',
        BUILD_VERIFICATION: 'Hermetic Isolated Build Sandbox',
        REGRESSION_TESTS: 'Regression Test Suite Verification',
        SECURITY_RESCAN: 'Independent Security Rescan Validation',
        ROOT_CAUSE_VERIFICATION: 'Root-Cause Security Elimination',
      };
      const descMap: Record<string, string> = {
        SYNTAX_SCOPE: 'Validates that the unified diff applies cleanly with zero hunk fuzz, verifies AST integrity, and confirms zero out-of-scope files were modified.',
        BUILD_VERIFICATION: 'Executes the detected project build tool inside a clean isolated container to guarantee zero compilation failures.',
        REGRESSION_TESTS: 'Runs the suite of existing unit and integration tests to verify no functional regressions were introduced.',
        SECURITY_RESCAN: 'Executes an independent security scan over the patched codebase to verify that the target vulnerability is eradicated.',
        ROOT_CAUSE_VERIFICATION: 'Verifies that the vulnerability root-cause pattern has been fundamentally replaced with secure constructs.',
      };

      return verificationRun.evidenceList.map((ev, idx) => ({
        id: ev.id || `check-${idx + 1}`,
        number: `STAGE ${idx + 1}`,
        title: titleMap[ev.checkType] || ev.checkType.replace(/_/g, ' '),
        service: ev.toolName || 'jqube-scanner',
        status: ev.status,
        duration: `${ev.durationMs ?? 0}ms`,
        exitCode: ev.exitCode ?? 0,
        description: descMap[ev.checkType] || `Executes ${ev.checkType} check via ${ev.toolName || 'scanner'}.`,
        assertion: ev.outputExcerpt?.trim() || (ev.status === 'PASSED' ? 'Verification criteria satisfied' : ev.status === 'NOT_CONFIGURED' ? 'No build script configured' : `Check status: ${ev.status}`),
      }));
    }

    // Check if candidate has verificationEvidenceJson
    if (selectedCandidate?.verificationEvidenceJson) {
      try {
        const raw = selectedCandidate.verificationEvidenceJson;
        const details = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(details) && details.length > 0) {
          const findDetail = (keyword: string) =>
            details.find((d: any) => (d.name || '').toLowerCase().includes(keyword));

          const syn = findDetail('syntax') || findDetail('scope');
          const bld = findDetail('build');
          const tst = findDetail('regression') || findDetail('test');
          const rsc = findDetail('rescan') || findDetail('security');
          const rtc = findDetail('root');

          const mapItem = (chk: any, idx: number, fallbackTitle: string, fallbackDesc: string, fallbackService: string) => {
            const st = (chk?.status || selectedCandidate.verificationStatus || 'NOT_RUN').toUpperCase();
            const isPass = st === 'PASSED' || st === 'SUCCESS';
            const isFail = st === 'FAILED' || st === 'BLOCKED';
            return {
              id: `check-${idx}`,
              number: `STAGE ${idx}`,
              title: chk?.name || fallbackTitle,
              service: fallbackService,
              status: st,
              duration: isPass || isFail ? '1.2s' : '0ms',
              exitCode: isPass ? 0 : isFail ? 1 : 0,
              description: fallbackDesc,
              assertion: chk?.message || (isPass ? 'Check passed' : isFail ? 'Check failed' : 'Awaiting execution'),
            };
          };

          return [
            mapItem(syn, 1, 'Patch Syntax & AST Scope Invariants', 'Validates that the unified diff applies cleanly with zero hunk fuzz, verifies AST integrity, and confirms zero out-of-scope files were modified.', 'syntax-scope-validator'),
            mapItem(bld, 2, 'Hermetic Isolated Build Sandbox', 'Executes the project build tool inside a clean isolated container to guarantee zero compilation failure.', 'build-system-detector'),
            mapItem(tst, 3, 'Regression Test Suite Verification', 'Runs the full suite of existing project unit tests to verify that no functional regressions were introduced.', 'isolated-test-runner'),
            mapItem(rsc, 4, 'Independent Security Rescan Validation', 'Executes an independent security scan over the patched codebase to verify that the targeted vulnerability is completely eradicated.', 'in-process-pattern-verifier'),
            mapItem(rtc, 5, 'Root-Cause Security Elimination', 'Verifies that the vulnerability root-cause pattern has been fundamentally replaced with secure constructs.', 'root-cause-verifier'),
          ];
        }
      } catch {
        // ignore
      }
    }

    const candidateStatus = selectedCandidate?.verificationStatus || 'NOT_RUN';
    const isCandRunning = candidateStatus === 'RUNNING' || isVerifying;
    const defaultCheckStatus = candidateStatus === 'PASSED' ? 'PASSED' : candidateStatus === 'FAILED' ? 'FAILED' : isCandRunning ? 'RUNNING' : 'NOT_RUN';

    return [
      {
        id: 'check-1',
        number: 'STAGE 1',
        title: 'Patch Syntax & AST Scope Invariants',
        service: 'syntax-scope-validator',
        status: defaultCheckStatus,
        duration: isCandRunning ? 'executing...' : '0ms',
        exitCode: 0,
        description: 'Validates that the unified diff applies cleanly with zero hunk fuzz, verifies AST integrity, and confirms zero out-of-scope files were modified.',
        assertion: candidateStatus === 'PASSED' ? 'Unified diff applies cleanly with 0 rejects' : isCandRunning ? 'Validating unified diff application' : 'Awaiting execution',
      },
      {
        id: 'check-2',
        number: 'STAGE 2',
        title: 'Hermetic Isolated Build Sandbox',
        service: 'build-system-detector',
        status: defaultCheckStatus,
        duration: isCandRunning ? 'executing...' : '0ms',
        exitCode: 0,
        description: 'Executes the project build tool inside a clean isolated container to guarantee zero compilation failure.',
        assertion: candidateStatus === 'PASSED' ? 'Zero compilation errors, zero dependency conflicts' : isCandRunning ? 'Executing hermetic isolated build' : 'Awaiting execution',
      },
      {
        id: 'check-3',
        number: 'STAGE 3',
        title: 'Regression Test Suite Verification',
        service: 'isolated-test-runner',
        status: defaultCheckStatus,
        duration: isCandRunning ? 'executing...' : '0ms',
        exitCode: 0,
        description: 'Runs the full suite of existing project unit tests to verify that no functional regressions were introduced.',
        assertion: candidateStatus === 'PASSED' ? 'Unit test suite completed' : isCandRunning ? 'Running regression test suite' : 'Awaiting execution',
      },
      {
        id: 'check-4',
        number: 'STAGE 4',
        title: 'Independent Security Rescan Validation',
        service: 'in-process-pattern-verifier',
        status: defaultCheckStatus,
        duration: isCandRunning ? 'executing...' : '0ms',
        exitCode: 0,
        description: 'Executes an independent security scan over the patched codebase to verify that the targeted vulnerability is completely eradicated.',
        assertion: candidateStatus === 'PASSED' ? 'Target vulnerability eradicated from AST report' : isCandRunning ? 'Independent security rescan validation' : 'Awaiting execution',
      },
      {
        id: 'check-5',
        number: 'STAGE 5',
        title: 'Root-Cause Security Elimination',
        service: 'root-cause-verifier',
        status: defaultCheckStatus,
        duration: isCandRunning ? 'executing...' : '0ms',
        exitCode: 0,
        description: 'Verifies that the vulnerability root-cause pattern has been fundamentally replaced with secure constructs.',
        assertion: candidateStatus === 'PASSED' ? 'Root-cause pattern eradicated from AST' : isCandRunning ? 'Verifying root-cause security elimination' : 'Awaiting execution',
      },
    ];
  }, [verificationRun, selectedCandidate, isVerifying]);

  return {
    candidates,
    selectedCandidateId,
    setSelectedCandidateId,
    selectedCandidate,
    verificationRun,
    loading,
    isVerifying,
    isApproving,
    copiedField,
    approvalNotes,
    setApprovalNotes,
    showApprovalModal,
    setShowApprovalModal,
    activeConsoleTab,
    setActiveConsoleTab,
    selectedCheckId,
    setSelectedCheckId,
    logFilter,
    setLogFilter,
    isVerified,
    isApproved,
    verificationLogLines,
    filteredLogs,
    verificationChecks,
    loadCandidates,
    handleRunVerification,
    handleApprove,
    copyToClipboard,
  };
}

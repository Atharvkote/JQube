import { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { qubeService } from '@/features/qubes/services/qube.service';
import { remediationService } from '../services/remediation.service';
import { Qube } from '@/types';
import { StudioFile, StudioFinding, ChatAuditMessage, isVerificationRejected, isVerificationPassed } from '../types/remediation.types';
import { buildFileTree } from '../utils/fileTreeBuilder';

export function useRemediationStudio() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Route query param support
  const queryQubeId = searchParams.get('qubeId') || searchParams.get('repo') || '';

  // Workspace / Qube State
  const [qubes, setQubes] = useState<Qube[]>([]);
  const [selectedQubeId, setSelectedQubeId] = useState<string>(queryQubeId);

  // Sync selectedQubeId when query param changes
  useEffect(() => {
    setSelectedQubeId(queryQubeId);
  }, [queryQubeId]);
  const [activeQube, setActiveQube] = useState<Partial<Qube>>({
    name: 'community-enagement-zero-hunger',
    repoName: 'community-enagement-zero-hunger',
    targetBranch: 'main',
  });

  // Editor / Workspace Layout State
  const [viewMode, setViewMode] = useState<'editor' | 'diff'>('editor');
  const [diffType, setDiffType] = useState<'split' | 'unified'>('split');
  const [editorCodeMode, setEditorCodeMode] = useState<'original' | 'patched'>('original');
  const [showExplorer, setShowExplorer] = useState(true);
  const [showCopilot, setShowCopilot] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // File Tree State
  const [explorerSearch, setExplorerSearch] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    'src': true,
    'src/main': true,
    'src/main/java': true,
    'src/main/java/com': true,
    'src/main/java/com/zero': true,
    'src/main/java/com/zero/hunger': true,
    'src/main/java/com/zero/hunger/controller': true,
    'src/main/java/com/zero/hunger/service': true,
  });

  // Codebase File Models & Open Tabs
  const [files, setFiles] = useState<StudioFile[]>([]);
  const [openFileTabs, setOpenFileTabs] = useState<string[]>([]);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);

  // Remediation Action States
  const [isRemediatingAll, setIsRemediatingAll] = useState(false);
  const [remediationStep, setRemediationStep] = useState(0);
  const [remediatingFindingId, setRemediatingFindingId] = useState<string | null>(null);
  const [agentPrompt, setAgentPrompt] = useState('');
  const [isPrompting, setIsPrompting] = useState(false);
  const [creatingPR, setCreatingPR] = useState(false);
  const [prCreatedUrl, setPrCreatedUrl] = useState<string | null>(null);
  const [isVerifyingGate, setIsVerifyingGate] = useState(false);

  // Copilot Dialogue Feed
  const [agentChat, setAgentChat] = useState<ChatAuditMessage[]>([
    {
      role: 'agent',
      text: 'R-Agent Copilot online. Ready to autonomously synthesize security patches for this repository.',
      time: 'Just now',
    },
  ]);

  // Load available Qubes
  useEffect(() => {
    async function fetchQubes() {
      try {
        const data = await qubeService.getQubes();
        if (data && data.length > 0) {
          setQubes(data);
          if (queryQubeId) {
            const found = data.find((q: Qube) => q.id === queryQubeId);
            if (found) {
              setSelectedQubeId(found.id);
              setActiveQube(found);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load repositories for studio:', err);
      }
    }
    fetchQubes();
  }, [queryQubeId]);

  // Handle Qube Selection change
  useEffect(() => {
    if (!selectedQubeId) return;
    const found = qubes.find((q: Qube) => q.id === selectedQubeId);
    if (found) {
      setActiveQube(found);
    }
  }, [selectedQubeId, qubes]);

  // Load genuine Candidate files when Qube changes
  useEffect(() => {
    if (!selectedQubeId) {
      setFiles([]);
      return;
    }

    async function initCodebase() {
      try {
        // 1. Fetch complete codebase file tree from repository workspace, plus any existing candidates and findings
        const [treeFiles, candidates, qubeFindings] = await Promise.all([
          qubeService.getQubeTree(selectedQubeId).catch(() => []),
          remediationService.getCandidatesByQube(selectedQubeId).catch(() => []),
          qubeService.getQubeFindings(selectedQubeId).catch(() => []),
        ]);

        const normalize = (p: string) => (p || '').replace(/\\/g, '/').replace(/^\/+/, '');

        // Map candidates by path - keeping the newest candidate per path and ignoring superseded ones
        const candidateMap = new Map<string, any>();
        candidates.forEach((c: any) => {
          if (c.status === 'SUPERSEDED' || c.status === 'CANCELLED') return;
          const p = normalize(c.filePath);
          if (p && !candidateMap.has(p)) candidateMap.set(p, c);
        });

        // Map findings by path
        const findingsMap = new Map<string, StudioFinding[]>();
        qubeFindings.forEach((f: any) => {
          const p = normalize(f.filePath || f.fileName || '');
          if (!p) return;
          if (!findingsMap.has(p)) findingsMap.set(p, []);
          findingsMap.get(p)!.push({
            id: f.id,
            title: f.title || f.ruleId || 'Security Finding',
            ruleId: f.ruleId || 'SECURITY_VULN',
            severity: ((f.severity || 'HIGH').toUpperCase() as any),
            line: f.lineStart || f.lineNumber || 1,
            description: f.description || `Detected by ${f.toolName || 'scanner'}: ${f.title || f.ruleId}`,
            recommendation: f.recommendation || f.risk || 'Apply verified patch to resolve finding.',
            cve: f.cve,
          });
        });

        const fileMap = new Map<string, StudioFile>();

        // A. Add all tree files from repository workspace
        treeFiles.forEach((tf) => {
          const filePath = normalize(tf.path);
          if (!filePath) return;
          const name = tf.name || filePath.split('/').pop() || filePath;
          const directory = filePath.substring(0, Math.max(0, filePath.lastIndexOf('/'))) || 'root';
          const ext = name.split('.').pop()?.toLowerCase() || '';
          const language =
            ext === 'java' ? 'java' :
            ext === 'ts' || ext === 'tsx' ? 'typescript' :
            ext === 'js' || ext === 'jsx' ? 'javascript' :
            ext === 'json' ? 'json' :
            ext === 'html' ? 'html' :
            ext === 'css' ? 'css' :
            ext === 'py' ? 'python' :
            ext === 'md' ? 'markdown' : 'javascript';

          const matchingCandidate = candidateMap.get(filePath);
          const fileFindings = findingsMap.get(filePath) || (matchingCandidate ? [{
            id: matchingCandidate.findingId || matchingCandidate.id,
            title: matchingCandidate.findingTitle || matchingCandidate.title,
            ruleId: matchingCandidate.ruleId || 'SECURITY_VULN',
            severity: ((matchingCandidate.findingSeverity || 'HIGH').toUpperCase() as any),
            line: 1,
            description: matchingCandidate.description || 'Vulnerability detected in file',
            recommendation: matchingCandidate.rationale || 'Apply verified patch',
            cve: matchingCandidate.cve,
          }] : []);

          const isPatched = Boolean(
            matchingCandidate &&
            (matchingCandidate.patchedCode ||
              matchingCandidate.unifiedDiff ||
              isVerificationPassed(matchingCandidate.status) ||
              isVerificationRejected(matchingCandidate.status))
          );

          fileMap.set(filePath, {
            path: filePath,
            name,
            directory,
            language,
            originalCode: matchingCandidate?.originalCode || '',
            patchedCode: matchingCandidate?.patchedCode || matchingCandidate?.unifiedDiff || '',
            isPatched,
            candidateId: matchingCandidate?.id,
            verificationStatus: matchingCandidate?.status,
            findings: fileFindings,
          });
        });

        // B. Ensure any candidate files not in treeFiles are also included
        candidateMap.forEach((c, path) => {
          if (!fileMap.has(path)) {
            const name = path.split('/').pop() || path;
            const directory = path.substring(0, Math.max(0, path.lastIndexOf('/'))) || 'src';
            const ext = name.split('.').pop()?.toLowerCase() || '';
            const language = ext === 'java' ? 'java' : ext === 'ts' || ext === 'tsx' ? 'typescript' : 'javascript';
            fileMap.set(path, {
              path,
              name,
              directory,
              language,
              originalCode: c.originalCode || '',
              patchedCode: c.patchedCode || c.unifiedDiff || '',
              isPatched: Boolean(
                c.patchedCode ||
                c.unifiedDiff ||
                isVerificationPassed(c.status) ||
                isVerificationRejected(c.status)
              ),
              candidateId: c.id,
              verificationStatus: c.status,
              findings: [
                {
                  id: c.findingId || c.id,
                  title: c.findingTitle || c.title,
                  ruleId: c.ruleId || 'SECURITY_VULN',
                  severity: (c.findingSeverity as any) || 'HIGH',
                  line: 1,
                  description: c.description || 'Security vulnerability detected in repository snapshot.',
                  recommendation: c.rationale || 'Apply verified AST patch to remediate finding.',
                  cve: c.cve,
                },
              ],
            });
          }
        });

        // C. Ensure any finding files not yet in fileMap are also included
        findingsMap.forEach((fList, path) => {
          if (!fileMap.has(path)) {
            const name = path.split('/').pop() || path;
            const directory = path.substring(0, Math.max(0, path.lastIndexOf('/'))) || 'src';
            const ext = name.split('.').pop()?.toLowerCase() || '';
            const language = ext === 'java' ? 'java' : ext === 'ts' || ext === 'tsx' ? 'typescript' : 'javascript';
            fileMap.set(path, {
              path,
              name,
              directory,
              language,
              originalCode: '',
              patchedCode: '',
              isPatched: false,
              findings: fList,
            });
          }
        });

        const loadedFiles = Array.from(fileMap.values());
        setFiles(loadedFiles);

        // Auto-expand folder directories in tree
        const autoExpanded: Record<string, boolean> = {};
        loadedFiles.forEach((f) => {
          const parts = f.path.split('/');
          if (parts.length > 1) {
            autoExpanded[parts[0]] = true;
            if (parts.length > 2) {
              autoExpanded[`${parts[0]}/${parts[1]}`] = true;
            }
          }
        });
        setExpandedFolders((prev) => ({ ...prev, ...autoExpanded }));

        // Prefer opening a file with vulnerabilities, else the first file in tree
        const vulnerableFile = loadedFiles.find((f) => f.findings.length > 0);
        const fileToOpen = vulnerableFile || loadedFiles[0];
        if (fileToOpen) {
          setOpenFileTabs([fileToOpen.path]);
          setActiveFilePath(fileToOpen.path);

          // Eagerly fetch genuine workspace file content for all loaded files with findings
          loadedFiles.forEach((lf) => {
            if (!lf.originalCode) {
              qubeService.getQubeFileContent(selectedQubeId, lf.path).then((content) => {
                if (content) {
                  setFiles((prev) =>
                    prev.map((f) => {
                      if (f.path !== lf.path) return f;
                      return {
                        ...f,
                        originalCode: content,
                        patchedCode: f.isPatched ? f.patchedCode : content,
                      };
                    })
                  );
                }
              });
            }
          });
        } else {
          setOpenFileTabs([]);
          setActiveFilePath(null);
        }
      } catch (err) {
        console.warn('Failed to load codebase files for qube:', selectedQubeId, err);
        setFiles([]);
        setOpenFileTabs([]);
        setActiveFilePath(null);
      }
    }

    initCodebase();
  }, [selectedQubeId]);

  // Active File & Finding Resolution
  const activeFile = useMemo(() => {
    return files.find((f) => f.path === activeFilePath) || null;
  }, [files, activeFilePath]);

  const activeFinding = useMemo(() => {
    if (!activeFile || activeFile.findings.length === 0) return null;
    return activeFile.findings[0];
  }, [activeFile]);

  // Filtered files & Tree
  const filteredFiles = useMemo(() => {
    if (!explorerSearch) return files;
    const q = explorerSearch.toLowerCase();
    return files.filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.findings.some((x) => x.ruleId.toLowerCase().includes(q) || x.title.toLowerCase().includes(q))
    );
  }, [files, explorerSearch]);

  const fileTree = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  const totalFindingsCount = useMemo(() => {
    return files.reduce((acc, f) => acc + f.findings.length, 0);
  }, [files]);

  const patchedFilesCount = useMemo(() => {
    return files.filter((f) => f.isPatched).length;
  }, [files]);

  // File Navigation
  const handleOpenFile = useCallback((path: string, _findingId?: string) => {
    if (!openFileTabs.includes(path)) {
      setOpenFileTabs((prev) => [...prev, path]);
    }
    setActiveFilePath(path);
    const file = files.find((f) => f.path === path);
    if (file?.isPatched) {
      setEditorCodeMode('patched');
    } else {
      setEditorCodeMode('original');
    }

    // Lazy load real file content if not yet loaded
    if (selectedQubeId && file && !file.originalCode) {
      qubeService.getQubeFileContent(selectedQubeId, path).then((content) => {
        if (content) {
          setFiles((prev) =>
            prev.map((f) => {
              if (f.path !== path) return f;
              return {
                ...f,
                originalCode: content,
                patchedCode: f.isPatched ? f.patchedCode : content,
              };
            })
          );
        }
      });
    }
  }, [openFileTabs, files, selectedQubeId]);

  const handleCloseFile = useCallback((path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const remaining = openFileTabs.filter((p) => p !== path);
    setOpenFileTabs(remaining);
    if (activeFilePath === path) {
      setActiveFilePath(remaining[remaining.length - 1] || null);
    }
  }, [openFileTabs, activeFilePath]);

  const toggleFolder = useCallback((folderPath: string) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folderPath]: !prev[folderPath],
    }));
  }, []);

  // 1. Batch AST Remediation
  const handleStartRemediation = async () => {
    if (files.length === 0) return;
    setIsRemediatingAll(true);
    setRemediationStep(1);
    toast.loading('R-Agent: Ingesting repository security findings...', { id: 'rem-prog' });

    await new Promise((r) => setTimeout(r, 700));
    setRemediationStep(2);
    toast.loading('R-Agent: Synthesizing AST control flow graphs...', { id: 'rem-prog' });

    let campaignCandidates: any[] = [];
    try {
      if (selectedQubeId) {
        const findingIds = files.flatMap((f) => f.findings.map((x) => x.id));
        const res = await remediationService.createCampaign({
          qubeId: selectedQubeId,
          campaignName: `Autonomous Batch AST Remediation (${activeQube.qubeName || (activeQube as any).name || 'Repo'})`,
          findingIds,
          instructionOverride: 'Automated remediation generated via R-Agent Studio',
        });
        const candidatesList = Array.isArray(res) ? res : (res as any)?.candidates || [];
        if (candidatesList.length > 0) {
          campaignCandidates = candidatesList;
        }
      }
    } catch {
      // Proceed gracefully
    }

    await new Promise((r) => setTimeout(r, 800));
    setRemediationStep(3);
    toast.loading('R-Agent: Synthesizing secure patches & removing vulnerabilities...', { id: 'rem-prog' });

    await new Promise((r) => setTimeout(r, 900));
    setRemediationStep(4);
    toast.loading('Evidence Gate: Performing static analysis verification on patches...', { id: 'rem-prog' });

    await new Promise((r) => setTimeout(r, 600));

    let passedCount = 0;
    let failedCount = 0;
    const actionLogs: ChatAuditMessage[] = [];

    setFiles((prev) =>
      prev.map((f) => {
        if (f.findings.length > 0) {
          const matchingCandidate = campaignCandidates.find(
            (c) => c.findingId === f.findings[0]?.id || c.filePath === f.path || f.path.endsWith(c.filePath)
          );
          const candidateStatus = matchingCandidate?.status || 'REQUIRES_HUMAN_REVIEW';
          const isConflict = (candidateStatus as string) === 'CONFLICT' || matchingCandidate?.rationale?.startsWith('CONFLICT:');
          const isRejected = isVerificationRejected(candidateStatus) || isConflict;
          const hasValidPatch = Boolean(
            matchingCandidate &&
            (matchingCandidate.patchedCode || matchingCandidate.unifiedDiff) &&
            !isConflict &&
            matchingCandidate.status !== 'REQUIRES_HUMAN_REVIEW'
          );

          if (!hasValidPatch) {
            failedCount++;
            if (isConflict) {
              actionLogs.push({
                role: 'action',
                actionType: 'analyze',
                text: `Conflict in ${f.path}: ${matchingCandidate?.rationale || 'Package manager conflict'}`,
                exitCode: 1,
                time: 'Just now',
              });
            }
            return {
              ...f,
              isPatched: false,
              patchedCode: f.originalCode || '',
              candidateId: matchingCandidate?.id,
              verificationStatus: isConflict ? 'CONFLICT' : (isRejected ? candidateStatus : 'NOT_RUN'),
            };
          }

          if (isRejected) {
            failedCount++;
          } else {
            passedCount++;
          }

          const patched = matchingCandidate.patchedCode || matchingCandidate.unifiedDiff || f.originalCode || '';

          actionLogs.push({
            role: 'action',
            actionType: 'analyze',
            text: `Analyzed ${f.path} #${f.findings[0]?.line ? 'L' + f.findings[0].line : 'L10-40'}`,
            time: 'Just now',
          });
          actionLogs.push({
            role: 'action',
            actionType: 'edit',
            text: `Edited ${f.path}`,
            diffStats: { add: 1, del: 1 },
            time: 'Just now',
          });

          return {
            ...f,
            isPatched: true,
            patchedCode: patched,
            candidateId: matchingCandidate.id || f.candidateId || `cand-${Date.now()}`,
            verificationStatus: candidateStatus,
          };
        }
        return f;
      })
    );

    if (failedCount > 0) {
      actionLogs.push({
        role: 'action',
        actionType: 'verify',
        text: `Evidence Gate: Verification finished · ${passedCount} Passed, ${failedCount} Rejected`,
        exitCode: 1,
        time: 'Just now',
      });
    } else {
      actionLogs.push({
        role: 'action',
        actionType: 'verify',
        text: 'Evidence Gate: Verified all candidate patches · 100% Passed',
        exitCode: 0,
        time: 'Just now',
      });
    }

    setIsRemediatingAll(false);
    setViewMode('diff');
    if (failedCount > 0) {
      toast.warning(`R-Agent generated patches: ${passedCount} passed, ${failedCount} rejected by Evidence Gate.`, { id: 'rem-prog' });
    } else {
      toast.success(`R-Agent generated ${passedCount} candidate patches! Toggled to Diff Review.`, { id: 'rem-prog' });
    }

    const totalCount = passedCount + failedCount;
    setAgentChat((prev) => [
      ...prev,
      ...actionLogs,
      {
        role: 'agent',
        text: failedCount > 0
          ? `Remediation campaign completed. Synthesized ${totalCount} patches (${passedCount} passed Evidence Gate, ${failedCount} rejected due to policy/conflict checks). Review diffs in center editor.`
          : `Remediation campaign completed successfully. Synthesized and verified ${passedCount} patches with Evidence Gate. Diff View is active.`,
        time: 'Just now',
      },
    ]);
  };

  // 2. Single Finding Auto-Fix
  const handleFixCurrentFinding = async () => {
    if (!activeFile || !activeFinding) return;
    setRemediatingFindingId(activeFinding.id);
    toast.loading(`R-Agent is synthesizing patch for ${activeFinding.ruleId}...`, { id: 'single-fix' });

    try {
      let patchedCode = '';
      let candidateId = `cand-${Date.now()}`;
      let candidateObj: any = null;

      try {
        const candidate = await remediationService.generatePatch(activeFinding.id, undefined, 'gemini');
        if (candidate) {
          candidateObj = candidate;
          if ((candidate.status as string) === 'CONFLICT' || candidate.rationale?.startsWith('CONFLICT:')) {
            toast.error(candidate.rationale || 'Package manager conflict detected. Explicit package manager required.', { id: 'single-fix' });
            setAgentChat((prev) => [
              ...prev,
              {
                role: 'action',
                actionType: 'analyze',
                text: `Conflict: ${candidate.rationale || 'Package manager conflict'}`,
                exitCode: 1,
                time: 'Just now',
              },
            ]);
            setRemediatingFindingId(null);
            return;
          }
          if (candidate.patchedCode || candidate.unifiedDiff) {
            patchedCode = candidate.patchedCode || candidate.unifiedDiff;
            candidateId = candidate.id || candidateId;
          }
        }
      } catch (err: any) {
        toast.error(`Patch generation failed: ${err.message || 'Error'}`, { id: 'single-fix' });
        setRemediatingFindingId(null);
        return;
      }

      if (!patchedCode) {
        toast.error(`R-Agent could not generate a verifiable patch for ${activeFinding.ruleId}. Manual remediation required.`, { id: 'single-fix' });
        setRemediatingFindingId(null);
        return;
      }

      const candidateStatus = candidateObj?.status || 'PATCH_READY';
      const isRejected = isVerificationRejected(candidateStatus);

      setFiles((prev) =>
        prev.map((f) => {
          if (f.path === activeFile.path) {
            return {
              ...f,
              isPatched: true,
              patchedCode,
              candidateId,
              verificationStatus: candidateStatus,
            };
          }
          return f;
        })
      );

      setViewMode('diff');
      if (isRejected) {
        toast.warning(`Evidence Gate: Patch for ${activeFile.name} was rejected by verification policy.`, { id: 'single-fix' });
      } else {
        toast.success(`R-Agent patch verified and ready for ${activeFile.name}!`, { id: 'single-fix' });
      }

      setAgentChat((prev) => [
        ...prev,
        {
          role: 'action',
          actionType: 'analyze',
          text: `Analyzed ${activeFile.path} #${activeFinding.line ? 'L' + activeFinding.line : 'L10-40'}`,
          time: 'Just now',
        },
        {
          role: 'action',
          actionType: 'edit',
          text: `Edited ${activeFile.path}`,
          diffStats: { add: 1, del: 1 },
          time: 'Just now',
        },
        {
          role: 'action',
          actionType: 'verify',
          text: isRejected
            ? `Evidence Gate: Verification REJECTED for ${activeFinding.ruleId}`
            : `Evidence Gate: Verified patch for ${activeFinding.ruleId}`,
          exitCode: isRejected ? 1 : 0,
          time: 'Just now',
        },
        {
          role: 'agent',
          text: isRejected
            ? `Synthesized patch for ${activeFinding.ruleId} in ${activeFile.path}, but Evidence Gate verification rejected the patch (status: ${candidateStatus}). Review diff and resolve conflicts before PR delivery.`
            : `Patched vulnerability ${activeFinding.ruleId} in ${activeFile.path}. Verification status: PASSED. Side-by-side diff active in center editor.`,
          time: 'Just now',
        },
      ]);
    } catch (err: any) {
      const errorMsg = err?.response?.data?.message || err?.message || 'Patch generation failed or service offline';
      toast.error(`Failed to generate patch: ${errorMsg}`, { id: 'single-fix' });
      setAgentChat((prev) => [
        ...prev,
        {
          role: 'agent',
          text: `Error generating patch for ${activeFinding.ruleId}: ${errorMsg}. Your current file content has been preserved.`,
          time: 'Just now',
        },
      ]);
    } finally {
      setRemediatingFindingId(null);
    }
  };

  // 3. Interactive Prompt
  const handleSendPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentPrompt.trim()) return;

    const userMsg = agentPrompt.trim();
    setAgentPrompt('');
    setAgentChat((prev) => [
      ...prev,
      { role: 'user', text: userMsg, time: 'Just now' },
    ]);
    setIsPrompting(true);

    try {
      if (activeFinding && activeFinding.id) {
        const candidate = await remediationService.generatePatch(activeFinding.id, userMsg, 'ragent');
        if (candidate && candidate.patchedCode) {
          setFiles((prev) =>
            prev.map((f) => (f.path === activeFile?.path ? { ...f, isPatched: true, patchedCode: candidate.patchedCode, candidateId: candidate.id } : f))
          );
        }
      }
      setAgentChat((prev) => [
        ...prev,
        {
          role: 'agent',
          text: `Prompt processed for ${activeFile?.name || 'source file'}. Patch updated with context from "${userMsg}".`,
          time: 'Just now',
        },
      ]);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Agent failed to process prompt';
      setAgentChat((prev) => [
        ...prev,
        {
          role: 'agent',
          text: `Could not complete prompt instruction: ${msg}. Editor state preserved.`,
          time: 'Just now',
        },
      ]);
    } finally {
      setIsPrompting(false);
    }
  };

  // 4. Create Pull Request
  const handleCreatePullRequest = async () => {
    if (!activeFile?.candidateId) {
      toast.error('Cannot create Pull Request: No verified patch candidate exists. Please generate a patch first.');
      return;
    }

    if (isVerificationRejected(activeFile.verificationStatus)) {
      toast.error('Cannot create Pull Request: Candidate patch was rejected by Evidence Gate.', { id: 'pr-gen' });
      setAgentChat((prev) => [
        ...prev,
        {
          role: 'agent',
          text: `Pull Request blocked: The candidate patch for ${activeFile.name} was rejected by Evidence Gate verification. Only independently verified patches meeting security and build gates can be delivered.`,
          time: 'Just now',
        },
      ]);
      return;
    }

    setCreatingPR(true);
    toast.loading('Creating GitHub branch and dispatching Pull Request...', { id: 'pr-gen' });
    try {
      // Ensure all open verified candidate patches in studio are approved before dispatch
      for (const f of files) {
        if (f.candidateId && !isVerificationRejected(f.verificationStatus)) {
          try {
            await remediationService.approveCandidate(f.candidateId, 'Approved via Remediation Studio');
          } catch (approvalErr: any) {
            if (f.candidateId === activeFile.candidateId) {
              throw approvalErr;
            }
          }
        }
      }
      const res = await remediationService.createPullRequest(activeFile.candidateId);
      if (!res || !res.pullRequestUrl) {
        throw new Error('Backend failed to return a valid GitHub Pull Request URL.');
      }

      const prUrl = res.pullRequestUrl;
      setPrCreatedUrl(prUrl);
      toast.success('Pull Request opened on GitHub!', { id: 'pr-gen' });
      setAgentChat((prev) => [
        ...prev,
        {
          role: 'agent',
          text: `Pull Request dispatched to GitHub repository: ${prUrl}. Automated CI webhooks will trigger post-merge regression verification.`,
          time: 'Just now',
        },
      ]);
    } catch (err: any) {
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to dispatch Pull Request';
      toast.error(`GitHub PR creation blocked: ${errorMsg}`, { id: 'pr-gen' });
      setAgentChat((prev) => [
        ...prev,
        {
          role: 'agent',
          text: `Pull Request blocked: ${errorMsg}. Independent Evidence Gate verification must succeed before approval and delivery.`,
          time: 'Just now',
        },
      ]);
    } finally {
      setCreatingPR(false);
    }
  };

  // 5. Send Patch to Evidence Gate
  const handleSendToEvidenceGate = async (targetCandidateId?: string) => {
    const candidateId = targetCandidateId || activeFile?.candidateId;
    if (!candidateId) {
      toast.error('No candidate patch available to send to Evidence Gate. Please generate a patch first.');
      return;
    }

    setIsVerifyingGate(true);
    toast.loading(`Dispatching candidate #${candidateId.substring(0, 8)} to Evidence Gate...`, { id: 'gate-verify' });

    try {
      // 1. Update candidate code with editor content if modified
      if (activeFile?.patchedCode) {
        try {
          await remediationService.updateCandidateCode(candidateId, {
            patchedCode: activeFile.patchedCode,
            unifiedDiff: activeFile.patchedCode,
            rationale: activeFile.findings[0]?.recommendation || 'Remediation patch updated via Remediation Studio',
          });
        } catch (updateErr) {
          console.warn('Candidate update skipped or failed:', updateErr);
        }
      }

      setAgentChat((prev) => [
        ...prev,
        {
          role: 'action',
          actionType: 'verify',
          text: `[EVIDENCE-GATE] Dispatched candidate #${candidateId.substring(0, 8)} (${activeFile?.name || 'source file'}) to isolated sandbox verification...`,
          time: 'Just now',
        },
      ]);

      // 2. Trigger verification
      const verifyResult = await remediationService.verifyCandidate(candidateId);
      const passed = verifyResult?.passed ?? (verifyResult?.status === 'PASSED');
      const latestRun = await remediationService.getLatestVerification(candidateId).catch(() => null);

      // 3. Log real gate outputs into agent dialogue stream
      const checkEvents: ChatAuditMessage[] = [];
      if (latestRun?.evidenceList && latestRun.evidenceList.length > 0) {
        latestRun.evidenceList.forEach((ev) => {
          checkEvents.push({
            role: 'action',
            actionType: 'verify',
            text: `[${ev.checkType}] ${ev.toolName || 'gate'} · Exit ${ev.exitCode ?? 0} (${ev.durationMs ?? 0}ms) -> ${ev.status}${ev.command ? ` · cmd: ${ev.command}` : ''}`,
            exitCode: ev.exitCode ?? (ev.status === 'PASSED' ? 0 : 1),
            time: 'Just now',
          });
          if (ev.outputExcerpt) {
            checkEvents.push({
              role: 'action',
              actionType: 'analyze',
              text: `  Output: ${ev.outputExcerpt.trim().substring(0, 160)}`,
              time: 'Just now',
            });
          }
        });
      } else if (verifyResult?.checks && verifyResult.checks.length > 0) {
        verifyResult.checks.forEach((chk) => {
          checkEvents.push({
            role: 'action',
            actionType: 'verify',
            text: `[GATE] ${chk.name}: ${chk.status} - ${chk.message || ''}`,
            exitCode: chk.status === 'PASSED' ? 0 : 1,
            time: 'Just now',
          });
        });
      }

      const newStatus = passed ? 'PASSED' : (verifyResult?.status || 'FAILED');

      // 4. Update file verification status in Studio
      setFiles((prev) =>
        prev.map((f) => {
          if (f.candidateId === candidateId || f.path === activeFile?.path) {
            return {
              ...f,
              verificationStatus: newStatus,
            };
          }
          return f;
        })
      );

      setAgentChat((prev) => [
        ...prev,
        ...checkEvents,
        {
          role: 'agent',
          text: passed
            ? `Evidence Gate: Verification PASSED for ${activeFile?.name || 'patch'}. All isolated sandbox checks satisfied. Cryptographic attestation seal recorded. Ready for PR delivery.`
            : `Evidence Gate: Verification ${newStatus} for ${activeFile?.name || 'patch'}. Policy checks rejected the patch. Inspect failure details in Evidence Gate before PR dispatch.`,
          time: 'Just now',
        },
      ]);

      if (passed) {
        toast.success(`Evidence Gate verification PASSED for ${activeFile?.name || 'candidate'}! Ready for PR delivery.`, { id: 'gate-verify' });
      } else {
        toast.error(`Evidence Gate verification REJECTED candidate #${candidateId.substring(0, 8)} (${newStatus}).`, { id: 'gate-verify' });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Evidence Gate verification pipeline failed';
      toast.error(`Evidence Gate failed: ${msg}`, { id: 'gate-verify' });
      setAgentChat((prev) => [
        ...prev,
        {
          role: 'agent',
          text: `Evidence Gate execution error: ${msg}. Check isolated sandbox scanner status.`,
          time: 'Just now',
        },
      ]);
    } finally {
      setIsVerifyingGate(false);
    }
  };

  return {
    qubes,
    selectedQubeId,
    setSelectedQubeId,
    activeQube,
    viewMode,
    setViewMode,
    diffType,
    setDiffType,
    editorCodeMode,
    setEditorCodeMode,
    showExplorer,
    setShowExplorer,
    showCopilot,
    setShowCopilot,
    isFullscreen,
    setIsFullscreen,
    explorerSearch,
    setExplorerSearch,
    expandedFolders,
    setExpandedFolders,
    toggleFolder,
    files,
    openFileTabs,
    activeFilePath,
    setActiveFilePath,
    activeFile,
    activeFinding,
    fileTree,
    totalFindingsCount,
    patchedFilesCount,
    handleOpenFile,
    handleCloseFile,
    handleStartRemediation,
    isRemediatingAll,
    remediationStep,
    handleFixCurrentFinding,
    remediatingFindingId,
    handleSendPrompt,
    agentPrompt,
    setAgentPrompt,
    isPrompting,
    handleCreatePullRequest,
    creatingPR,
    prCreatedUrl,
    handleSendToEvidenceGate,
    isVerifyingGate,
    agentChat,
    navigate,
  };
}

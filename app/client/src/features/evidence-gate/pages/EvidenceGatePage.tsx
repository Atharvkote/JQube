import React, { useState } from 'react';
import { useEvidenceGate } from '../hooks/useEvidenceGate';
import { EvidenceGateBanner } from '../components/EvidenceGateBanner';
import { EvidenceCandidateSelector } from '../components/EvidenceCandidateSelector';
import { EvidenceStageProgress } from '../components/EvidenceStageProgress';
import { EvidenceChecklistCard } from '../components/EvidenceChecklistCard';
import { EvidenceConsoleViewport } from '../components/EvidenceConsoleViewport';
import { EvidenceApprovalModal } from '../components/EvidenceApprovalModal';
import { RepositorySecurityOverview } from '../components/RepositorySecurityOverview';
import { FindingVerificationDetails } from '../components/FindingVerificationDetails';
import { BaselineComparisonView } from '../components/BaselineComparisonView';
import { PolicyExceptionModal } from '../components/PolicyExceptionModal';
import { EvidenceArtifactViewer } from '../components/EvidenceArtifactViewer';
import { remediationService } from '@/features/remediation/services/remediation.service';
import { toast } from 'sonner';
import { Wrench, GitCompare, ShieldCheck, FileText, ShieldAlert } from 'lucide-react';

export default function EvidenceGatePage() {
  const {
    candidates,
    selectedCandidateId,
    setSelectedCandidateId,
    selectedCandidate,
    isVerifying,
    isApproving,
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
    handleRunVerification,
    handleApprove,
    copyToClipboard,
  } = useEvidenceGate();

  // Phase 3 View Modes & Modals
  const [activeViewMode, setActiveViewMode] = useState<'workbench' | 'baseline' | 'rootCause'>('workbench');
  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [showArtifactViewer, setShowArtifactViewer] = useState(false);

  // Computed Governance Stats
  const totalFindings = Math.max(candidates.length, 1);
  const verifiedCount = candidates.filter((c) => c.verificationStatus === 'PASSED').length;
  const failedCount = candidates.filter((c) => c.verificationStatus === 'FAILED').length;
  const coveragePercent = totalFindings > 0 ? (verifiedCount / totalFindings) * 100 : 0;

  const handleCreatePolicyException = async (payload: any) => {
    try {
      await remediationService.createPolicyException(payload);
      toast.success('Policy exception authorized and audit log persisted.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to authorize exception.');
      throw err;
    }
  };

  return (
    <div className="space-y-6 pb-12 selection:bg-[#FF3B3B] selection:text-white font-sans">
      {/* 1. Repository Security Overview & Governance Badge */}
      <RepositorySecurityOverview
        totalFindings={totalFindings}
        verifiedCount={verifiedCount}
        failedCount={failedCount}
        newCount={0}
        reopenedCount={0}
        coveragePercent={coveragePercent}
        gateStatus={isVerified ? 'PASSED' : selectedCandidate?.verificationStatus === 'FAILED' ? 'FAILED' : 'REQUIRES_REVIEW'}
        activePolicyName="Enterprise Strict Gate Policy v1.0.0"
      />

      {/* 2. Header Banner & Verification Triggers */}
      <EvidenceGateBanner
        isVerified={isVerified}
        isApproved={isApproved}
        selectedCandidate={selectedCandidate}
        isVerifying={isVerifying}
        onRunVerification={handleRunVerification}
        onOpenApproval={() => setShowApprovalModal(true)}
      />

      {/* 3. Navigation View Mode Selector & Utility Buttons */}
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-3 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveViewMode('workbench')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeViewMode === 'workbench'
                ? 'bg-zinc-800 text-white border border-zinc-700'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-[#FF3B3B]" />
            Verification Workbench
          </button>

          <button
            onClick={() => setActiveViewMode('rootCause')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeViewMode === 'rootCause'
                ? 'bg-zinc-800 text-white border border-zinc-700'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Root-Cause Proof
          </button>

          <button
            onClick={() => setActiveViewMode('baseline')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeViewMode === 'baseline'
                ? 'bg-zinc-800 text-white border border-zinc-700'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5 text-zinc-300" />
            Differential Baseline
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowArtifactViewer(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161B22] hover:bg-[#1F2633] text-zinc-300 border border-zinc-800 transition-all cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-zinc-400" />
            Inspect Artifacts
          </button>

          <button
            onClick={() => setShowExceptionModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#161B22] hover:bg-[#1F2633] text-zinc-300 border border-zinc-800 transition-all cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            Policy Exception
          </button>
        </div>
      </div>

      {/* 4. Tab Content: Workbench */}
      {activeViewMode === 'workbench' && (
        <div className="space-y-6">
          <EvidenceCandidateSelector
            candidates={candidates}
            selectedCandidateId={selectedCandidateId}
            onSelectCandidateId={setSelectedCandidateId}
            selectedCandidate={selectedCandidate}
            onViewDiff={() => setActiveConsoleTab('diff')}
          />

          <EvidenceStageProgress
            isVerified={isVerified}
            checks={verificationChecks}
            selectedCheckId={selectedCheckId}
            onSelectCheckId={setSelectedCheckId}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <EvidenceChecklistCard
              checks={verificationChecks}
              selectedCheckId={selectedCheckId}
              onSelectCheckId={setSelectedCheckId}
              patchHash={selectedCandidate?.patchHash}
              onCopyHash={copyToClipboard}
            />

            <EvidenceConsoleViewport
              activeConsoleTab={activeConsoleTab}
              setActiveConsoleTab={setActiveConsoleTab}
              filteredLogs={filteredLogs}
              verificationLogLines={verificationLogLines}
              logFilter={logFilter}
              setLogFilter={setLogFilter}
              selectedCandidate={selectedCandidate}
              onCopy={copyToClipboard}
            />
          </div>
        </div>
      )}

      {/* 5. Tab Content: Root-Cause Verification Details */}
      {activeViewMode === 'rootCause' && (
        <FindingVerificationDetails
          findingTitle={selectedCandidate?.findingTitle || selectedCandidate?.title || 'Security Finding'}
          ruleId={selectedCandidate?.ruleId || 'security.audit.finding'}
          severity={selectedCandidate?.findingSeverity || 'HIGH'}
          cwe={selectedCandidate?.cve || 'N/A'}
          filePath={selectedCandidate?.filePath || 'N/A'}
          rootCauseCategory={selectedCandidate?.ruleId || 'Security Finding'}
          rootCauseStrategy={selectedCandidate?.modelProvider || 'AST Remediation'}
          rootCauseDetails={selectedCandidate?.rationale || 'Remediation patch generated to resolve vulnerability while preserving build and behavioral invariants.'}
          rootCauseVerified={isVerified}
          checks={verificationChecks.map((c) => ({
            name: c.title,
            status: c.status,
            message: c.assertion,
            durationMs: parseInt(c.duration, 10) || 0,
          }))}
          baseCommitSha={selectedCandidate?.baseCommitSha || 'HEAD'}
          patchHash={selectedCandidate?.patchHash || 'Awaiting verification seal'}
          evidenceChecksum={selectedCandidate?.patchHash || undefined}
          policyDecision={isVerified ? 'PASSED' : (selectedCandidate?.verificationStatus || 'REQUIRES_REVIEW')}
          decisionReason={isVerified ? 'All independent verification checks passed. Patch verified safe, clean-building, and resolves target vulnerability root cause.' : 'Awaiting or failed independent verification.'}
          onOpenExceptionModal={() => setShowExceptionModal(true)}
        />
      )}

      {/* 6. Tab Content: Differential Baseline View */}
      {activeViewMode === 'baseline' && (
        <BaselineComparisonView
          baselineCommitSha={selectedCandidate?.baseCommitSha || 'HEAD'}
          currentCommitSha="HEAD"
          totalBaselineFindings={totalFindings}
          totalCurrentFindings={Math.max(0, totalFindings - verifiedCount)}
          resolvedFindings={
            isVerified && selectedCandidate
              ? [
                  {
                    ruleId: selectedCandidate.ruleId || 'security.audit.rule',
                    title: selectedCandidate.findingTitle || selectedCandidate.title,
                    filePath: selectedCandidate.filePath,
                    severity: selectedCandidate.findingSeverity || 'HIGH',
                    status: 'RESOLVED',
                  },
                ]
              : []
          }
          newFindings={[]}
          existingFindings={
            !isVerified && selectedCandidate
              ? [
                  {
                    ruleId: selectedCandidate.ruleId || 'security.audit.rule',
                    title: selectedCandidate.findingTitle || selectedCandidate.title,
                    filePath: selectedCandidate.filePath,
                    severity: selectedCandidate.findingSeverity || 'HIGH',
                    status: 'OPEN',
                  },
                ]
              : []
          }
          severityChangedFindings={[]}
          acceptedRiskFindings={[]}
        />
      )}

      {/* Modals */}
      <EvidenceApprovalModal
        isOpen={showApprovalModal}
        onClose={() => setShowApprovalModal(false)}
        approvalNotes={approvalNotes}
        setApprovalNotes={setApprovalNotes}
        isApproving={isApproving}
        onConfirm={handleApprove}
      />

      <PolicyExceptionModal
        isOpen={showExceptionModal}
        onClose={() => setShowExceptionModal(false)}
        findingTitle={selectedCandidate?.findingTitle || selectedCandidate?.title || 'Selected Finding'}
        findingId={selectedCandidate?.findingId || selectedCandidate?.id || 'finding-1'}
        qubeId={selectedCandidate?.qubeId || 'qube-1'}
        onSubmit={handleCreatePolicyException}
      />

      <EvidenceArtifactViewer
        isOpen={showArtifactViewer}
        onClose={() => setShowArtifactViewer(false)}
        scannerReportJson={selectedCandidate?.verificationEvidenceJson}
        buildLog={selectedCandidate?.verificationLogs}
        testLog={selectedCandidate?.verificationLogs || 'No test log recorded.'}
        diffContent={selectedCandidate?.unifiedDiff}
        patchHash={selectedCandidate?.patchHash}
        evidenceChecksum={selectedCandidate?.patchHash || undefined}
      />
    </div>
  );
}

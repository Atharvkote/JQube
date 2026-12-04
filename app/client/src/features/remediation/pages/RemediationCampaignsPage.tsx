import React from 'react';
import { Cpu, Sliders, Code2, Clock } from 'lucide-react';
import RepoSelectionTable, { ActiveRepoBanner } from '@/features/repositories/components/repo-selection-table';
import { useRemediationCampaigns } from '../hooks/useRemediationCampaigns';
import { CampaignPlanner } from '../components/Campaigns/CampaignPlanner';
import { CampaignWorkspace } from '../components/Campaigns/CampaignWorkspace';
import { CampaignHistory } from '../components/Campaigns/CampaignHistory';
import { CampaignApprovalModal } from '../components/Campaigns/CampaignApprovalModal';

export default function RemediationCampaignsPage() {
  const {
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
    repositoryFingerprint,
    loadData,
  } = useRemediationCampaigns();

  if (!selectedQubeFilter) {
    return (
      <div className="p-6">
        <RepoSelectionTable
          pageTitle="Select a Repository for Remediation Campaign"
          pageSubtitle="Choose a registered codebase to orchestrate multi-finding collective patches and batch automated pull request generation."
          badge="AI REMEDIATION CAMPAIGN"
          badgeVariant="red"
          badgeIcon={Cpu}
          breadcrumbs={[
            { label: 'AI Remediation', href: '/remediation' },
            { label: 'Campaigns' },
            { label: 'Select Repository' },
          ]}
          targetActionLabel="Start Campaign"
          targetActionIcon={Cpu}
          onSelectRepo={(qube) => {
            setSelectedQubeFilter(qube.id);
            setSelectedQube(qube);
            navigate(`/remediation/campaigns?qubeId=${qube.id}`, { replace: true });
          }}
          onSeeFindings={(qube) => {
            navigate(`/vulnerabilities?qubeId=${qube.id}`);
          }}
          onLaunchRemediation={(qube) => {
            navigate(`/remediation?qubeId=${qube.id}`);
          }}
          preloadedFindings={findings.length > 0 ? findings : undefined}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07080B] text-zinc-100 p-6 space-y-6">
      {/* 1. Header & Hero Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 flex items-center justify-center text-[#FF3B3B] shadow-[0_0_15px_rgba(255,59,59,0.2)]">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-white font-mono">
                  Multi-Finding Remediation Campaigns
                </h1>
                <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded bg-[#FF3B3B]/20 text-[#FF3B3B] border border-[#FF3B3B]/30">
                  R-Agent Orchestrator
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Batch finding orchestration, collective multi-file patch synthesis, interactive diff workspace, and cryptographic Evidence Gate validation.
              </p>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-1 bg-[#0F1117] p-1 rounded-xl border border-zinc-800">
          <button
            onClick={() => setActiveTab('launchpad')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'launchpad'
                ? 'bg-[#FF3B3B] text-white shadow-lg shadow-[#FF3B3B]/20'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Campaign Planner
          </button>
          <button
            onClick={() => setActiveTab('workspace')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'workspace'
                ? 'bg-[#FF3B3B] text-white shadow-lg shadow-[#FF3B3B]/20'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Code Review Workspace
            {allCandidates.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/40 text-zinc-200">
                {allCandidates.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[#FF3B3B] text-white shadow-lg shadow-[#FF3B3B]/20'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Campaign Observatory
          </button>
        </div>
      </div>

      {/* Active Repository Banner */}
      <ActiveRepoBanner
        qube={selectedQube || { id: selectedQubeFilter, name: selectedQubeFilter }}
        totalFindingsCount={filteredFindings.length}
        onSwitchRepo={() => {
          setSelectedQubeFilter('');
          setSelectedQube(null);
          navigate('/remediation/campaigns', { replace: true });
        }}
        showFindingsShortcut={true}
        showRemediationShortcut={true}
      />

      {/* 2. Tab: Campaign Planner */}
      {activeTab === 'launchpad' && (
        <CampaignPlanner
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          severityFilter={severityFilter}
          setSeverityFilter={setSeverityFilter}
          groupBy={groupBy}
          setGroupBy={setGroupBy}
          selectAllFiltered={selectAllFiltered}
          clearSelection={clearSelection}
          filteredFindings={filteredFindings}
          selectedFindingIds={selectedFindingIds}
          loadingFindings={loadingFindings}
          findingsGroupedByFile={findingsGroupedByFile}
          findingsGroupedByRule={findingsGroupedByRule}
          toggleSelectFinding={toggleSelectFinding}
          scopeSummary={scopeSummary}
          campaignName={campaignName}
          setCampaignName={setCampaignName}
          modelProvider={modelProvider}
          setModelProvider={setModelProvider}
          instructionOverride={instructionOverride}
          setInstructionOverride={setInstructionOverride}
          handleLaunchCampaign={handleLaunchCampaign}
          isLaunching={isLaunching}
          repositoryFingerprint={repositoryFingerprint}
        />
      )}

      {/* 3. Tab: Code Review Workspace */}
      {activeTab === 'workspace' && (
        <CampaignWorkspace
          allCandidates={allCandidates}
          selectedCandidate={selectedCandidate}
          handleSelectCandidate={handleSelectCandidate}
          isEditingCode={isEditingCode}
          setIsEditingCode={setIsEditingCode}
          editedCode={editedCode}
          setEditedCode={setEditedCode}
          isSavingCandidate={isSavingCandidate}
          handleSaveCodeEdits={handleSaveCodeEdits}
          isVerifying={isVerifying}
          handleRunEvidenceGate={handleRunEvidenceGate}
          isApproving={isApproving}
          setApprovalModalOpen={setApprovalModalOpen}
          isCreatingPR={isCreatingPR}
          handleCreatePullRequest={handleCreatePullRequest}
          fileChangesList={fileChangesList}
          activeFileIndex={activeFileIndex}
          setActiveFileIndex={setActiveFileIndex}
          activeFile={activeFile}
          navigate={navigate}
        />
      )}

      {/* 4. Tab: Campaign History */}
      {activeTab === 'history' && (
        <CampaignHistory
          allCandidates={allCandidates}
          loadData={loadData}
          handleSelectCandidate={handleSelectCandidate}
          setActiveTab={setActiveTab}
        />
      )}

      {/* Approval Authorization Modal */}
      <CampaignApprovalModal
        isOpen={approvalModalOpen}
        onClose={() => setApprovalModalOpen(false)}
        approverNotes={approverNotes}
        setApproverNotes={setApproverNotes}
        selectedCandidate={selectedCandidate}
        handleApproveCandidate={handleApproveCandidate}
        isApproving={isApproving}
      />
    </div>
  );
}

import React from 'react';
import ErrorBoundary from '@/core/errors/error-boundary';
import { Bot } from 'lucide-react';
import RepoSelectionTable from '@/features/repositories/components/repo-selection-table';
import { StudioHeader } from '../components/StudioHeader';
import { FileExplorer } from '../components/FileExplorer/FileExplorer';
import { CodeEditor } from '../components/CodeEditor/CodeEditor';
import { AIChatPanel } from '../components/AIChatPanel';
import { useRemediationStudio } from '../hooks/useRemediationStudio';
import { Qube } from '@/types';

export const AIRemediationPage: React.FC = () => {
  const {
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
  } = useRemediationStudio();

  // If no repository is selected yet, show repository selector table within standard layout (sidebar visible)
  if (!selectedQubeId) {
    return (
      <div className="w-full font-sans">
        <RepoSelectionTable
          pageTitle="Select a Repository to Launch AI Remediation Studio"
          pageSubtitle="Choose a target repository to open the full-screen IDE code editor, AST diff viewer, and R-Agent autonomous patch synthesizer."
          badge="AI REMEDIATION STUDIO"
          badgeVariant="red"
          badgeIcon={Bot}
          breadcrumbs={[
            { label: 'AI Remediation', href: '/remediation' },
            { label: 'Remediation Studio' },
            { label: 'Select Repository' },
          ]}
          targetActionLabel="Launch Studio"
          targetActionIcon={Bot}
          onSelectRepo={(qube: Qube) => {
            setSelectedQubeId(qube.id);
            navigate(`/remediation?qubeId=${qube.id}`);
          }}
          onSeeFindings={(qube: Qube) => {
            navigate(`/vulnerabilities?qubeId=${qube.id}`);
          }}
          onLaunchRemediation={(qube: Qube) => {
            setSelectedQubeId(qube.id);
            navigate(`/remediation?qubeId=${qube.id}`);
          }}
          preloadedQubes={qubes.length > 0 ? qubes : undefined}
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#06080F] flex flex-col h-screen w-screen overflow-hidden font-sans select-none text-zinc-200">
      {/* Top Toolbar */}
      <StudioHeader
        qubeName={activeQube?.repoName || activeQube?.name || 'Codebase'}
        targetBranch={activeQube?.targetBranch || 'main'}
        totalFindingsCount={totalFindingsCount}
        patchedFilesCount={patchedFilesCount}
        viewMode={viewMode}
        setViewMode={setViewMode}
        showCopilot={showCopilot}
        setShowCopilot={setShowCopilot}
        isFullscreen={isFullscreen}
        setIsFullscreen={setIsFullscreen}
        selectedQubeId={selectedQubeId}
      />

      {/* 3-Pane Full-Screen IDE Layout */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Pane 1 (Left): File & Vulnerability Explorer */}
        <FileExplorer
          showExplorer={showExplorer}
          files={files}
          fileTree={fileTree}
          explorerSearch={explorerSearch}
          setExplorerSearch={setExplorerSearch}
          expandedFolders={expandedFolders}
          setExpandedFolders={setExpandedFolders}
          toggleFolder={toggleFolder}
          activeQube={activeQube}
          activeFilePath={activeFilePath}
          handleOpenFile={handleOpenFile}
          totalFindingsCount={totalFindingsCount}
          patchedFilesCount={patchedFilesCount}
        />

        {/* Pane 2 (Middle): VS Code Editor & AST Diff Reviewer */}
        <ErrorBoundary variant="feature" featureName="Remediation Editor & Diff Viewer">
          <CodeEditor
            activeFile={activeFile}
            activeFinding={activeFinding}
            viewMode={viewMode}
            setViewMode={setViewMode}
            diffType={diffType}
            setDiffType={setDiffType}
            editorCodeMode={editorCodeMode}
            setEditorCodeMode={setEditorCodeMode}
            openFileTabs={openFileTabs}
            files={files}
            activeFilePath={activeFilePath}
            setActiveFilePath={setActiveFilePath}
            handleCloseFile={handleCloseFile}
            handleFixCurrentFinding={handleFixCurrentFinding}
            remediatingFindingId={remediatingFindingId}
            isRemediatingAll={isRemediatingAll}
          />
        </ErrorBoundary>

        {/* Pane 3 (Right): R-Agent Autonomous Copilot */}
        <AIChatPanel
          showCopilot={showCopilot}
          handleStartRemediation={handleStartRemediation}
          isRemediatingAll={isRemediatingAll}
          remediationStep={remediationStep}
          totalFindingsCount={totalFindingsCount}
          patchedFilesCount={patchedFilesCount}
          files={files}
          setActiveFilePath={setActiveFilePath}
          setViewMode={setViewMode}
          prCreatedUrl={prCreatedUrl}
          handleCreatePullRequest={handleCreatePullRequest}
          creatingPR={creatingPR}
          handleSendToEvidenceGate={handleSendToEvidenceGate}
          isVerifyingGate={isVerifyingGate}
          agentChat={agentChat}
          isPrompting={isPrompting}
          handleSendPrompt={handleSendPrompt}
          agentPrompt={agentPrompt}
          setAgentPrompt={setAgentPrompt}
          activeFile={activeFile}
        />
      </div>
    </div>
  );
};

export default AIRemediationPage;

import React from 'react';
import { useScanQube } from '../hooks/useScanQube';
import { ScanQubeHeader } from '../components/ScanQube/ScanQubeHeader';
import { ScanTelemetryMetrics } from '../components/ScanQube/ScanTelemetryMetrics';
import { ScannerEnginesHUD } from '../components/ScanQube/ScannerEnginesHUD';
import { ScanPipelineMatrix } from '../components/ScanQube/ScanPipelineMatrix';
import { ScanConsoleTerminal } from '../components/ScanQube/ScanConsoleTerminal';

export default function ScanQubePage() {
  const {
    qubes,
    selectedQube,
    setSelectedQube,
    isQubeDropdownOpen,
    setIsQubeDropdownOpen,
    activeTab,
    setActiveTab,
    setLogs,
    currentStage,
    activeJobId,
    displayCommit,
    isScanning,
    isAutoScroll,
    setIsAutoScroll,
    logSearchQuery,
    setLogSearchQuery,
    logFilterLevel,
    setLogFilterLevel,
    elapsedTime,
    toolStatuses,
    severityCounts,
    findings,
    scrollRef,
    filteredLogs,
    getStageState,
    getSeverityBadgeClass,
    handleTriggerScan,
    loadScanDetails,
    handleCopyLogs,
    handleDownloadLogs,
  } = useScanQube();

  return (
    <div className="min-h-[calc(100vh-4rem)] text-white flex flex-col space-y-5 p-3 sm:p-5 lg:p-7 relative overflow-hidden selection:bg-[#FF3B3B] selection:text-white">
      {/* Background Animated Gradient Mesh Glows */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-[#FF3B3B]/[0.03] rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="absolute bottom-10 left-10 w-[450px] h-[450px] bg-red-600/[0.02] rounded-full blur-[130px] pointer-events-none -z-10" />
      <div className="absolute inset-0 bg-[radial-gradient(#FF3B3B_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.025] pointer-events-none -z-10" />

      {/* 1. Top Header & Qube Selector */}
      <ScanQubeHeader
        qubes={qubes}
        selectedQube={selectedQube}
        setSelectedQube={setSelectedQube}
        isQubeDropdownOpen={isQubeDropdownOpen}
        setIsQubeDropdownOpen={setIsQubeDropdownOpen}
        displayCommit={displayCommit}
        activeJobId={activeJobId}
        isScanning={isScanning}
        onRefresh={() => loadScanDetails(activeJobId || undefined)}
        onTriggerScan={handleTriggerScan}
      />

      {/* 2. Top Telemetry Metrics */}
      <ScanTelemetryMetrics
        currentStage={currentStage}
        isScanning={isScanning}
        elapsedTime={elapsedTime}
        severityCounts={severityCounts}
      />

      {/* 3. Docker Scanner Engines HUD */}
      <ScannerEnginesHUD toolStatuses={toolStatuses} />

      {/* 4. Pipeline Matrix & Terminal HUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <ScanPipelineMatrix
          currentStage={currentStage}
          getStageState={getStageState}
        />

        <ScanConsoleTerminal
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          findings={findings}
          totalFindingsCount={severityCounts.total}
          filteredLogs={filteredLogs}
          isScanning={isScanning}
          currentStage={currentStage}
          logSearchQuery={logSearchQuery}
          setLogSearchQuery={setLogSearchQuery}
          logFilterLevel={logFilterLevel}
          setLogFilterLevel={setLogFilterLevel}
          isAutoScroll={isAutoScroll}
          setIsAutoScroll={setIsAutoScroll}
          onClearLogs={() => setLogs([])}
          onCopyLogs={handleCopyLogs}
          onDownloadLogs={handleDownloadLogs}
          onLoadScanDetails={loadScanDetails}
          scrollRef={scrollRef}
          getSeverityBadgeClass={getSeverityBadgeClass}
          selectedQubeId={selectedQube?.id}
          activeJobId={activeJobId}
        />
      </div>
    </div>
  );
}

import React from 'react';
import { useWebhookLogs } from '../hooks/useWebhookLogs';
import { WebhookLogsHeader } from '../components/WebhookLogsHeader';
import { WebhookTrafficChart } from '../components/WebhookTrafficChart';
import { WebhookFilterBar } from '../components/WebhookFilterBar';
import { WebhookEventTable } from '../components/WebhookEventTable';
import { WebhookDetailDrawer } from '../components/WebhookDetailDrawer';

export default function WebhookLogsPage() {
  const {
    filteredLogs,
    failedLogs,
    chartData,
    filters,
    setFilters,
    showFilterBar,
    setShowFilterBar,
    isLiveSimulating,
    setIsLiveSimulating,
    selectedLog,
    isDrawerOpen,
    setIsDrawerOpen,
    isPayloadExpanded,
    setIsPayloadExpanded,
    copiedField,
    activeTab,
    setActiveTab,
    chartTimeRange,
    setChartTimeRange,
    openDropdownId,
    setOpenDropdownId,
    highlightedRowId,
    handleCopy,
    handleManualRefresh,
    handleExport,
    handleOpenDrawer,
    handleClearFilters,
    handleRetryWebhook,
  } = useWebhookLogs();

  return (
    <div className="space-y-6 pb-12 text-slate-100 font-sans min-h-screen">
      {/* 1. Header & Quick Controls */}
      <WebhookLogsHeader
        isLiveSimulating={isLiveSimulating}
        setIsLiveSimulating={setIsLiveSimulating}
        showFilterBar={showFilterBar}
        setShowFilterBar={setShowFilterBar}
        filters={filters}
        handleExport={handleExport}
        handleManualRefresh={handleManualRefresh}
      />

      {/* 2. Volume & Health Overview */}
      <WebhookTrafficChart
        chartData={chartData}
        chartTimeRange={chartTimeRange}
        setChartTimeRange={setChartTimeRange}
      />

      {/* 3. Search & Filter Bar */}
      <WebhookFilterBar
        filters={filters}
        setFilters={setFilters}
        showFilterBar={showFilterBar}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        filteredCount={filteredLogs.length}
        failedCount={failedLogs.length}
        onClearFilters={handleClearFilters}
      />

      {/* 4. Live Events / Insights / Failures Table */}
      <WebhookEventTable
        logs={filteredLogs}
        failedLogs={failedLogs}
        activeTab={activeTab}
        highlightedRowId={highlightedRowId}
        openDropdownId={openDropdownId}
        setOpenDropdownId={setOpenDropdownId}
        handleOpenDrawer={handleOpenDrawer}
        handleCopy={handleCopy}
        onClearFilters={handleClearFilters}
        onRetryWebhook={handleRetryWebhook}
      />

      {/* 5. Detail Right Drawer */}
      <WebhookDetailDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        selectedLog={selectedLog}
        isPayloadExpanded={isPayloadExpanded}
        setIsPayloadExpanded={setIsPayloadExpanded}
        copiedField={copiedField}
        handleCopy={handleCopy}
        onRetryWebhook={handleRetryWebhook}
      />
    </div>
  );
}

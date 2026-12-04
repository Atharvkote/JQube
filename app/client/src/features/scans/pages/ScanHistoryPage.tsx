// JQube — Scan History Page — Enterprise Dark Obsidian Cyber UI
// Composition page: Displays historical scan executions with metrics, filters, and direct console links.

import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, RefreshCw, Zap } from 'lucide-react';
import { ActiveRepoBanner } from '@/features/repositories/components/repo-selection-table';
import Pagination from '@/shared/components/data-display/pagination';
import PageHeader from '@/shared/components/data-display/page-header';
import { useScanHistory } from '../hooks/useScanHistory';
import { ScanHistoryMetrics } from '../components/ScanHistoryMetrics';
import { ScanHistoryFilterBar } from '../components/ScanHistoryFilterBar';
import { ScanHistoryTable } from '../components/ScanHistoryTable';

export default function ScanHistory() {
  const {
    scanHistory,
    qubes,
    scanLoading,
    selectedQubeId,
    selectedQube,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    currentPage,
    setCurrentPage,
    isRefreshing,
    copiedId,
    filteredHistory,
    currentItems,
    totalPages,
    metrics,
    handleRefresh,
    handleSelectQubeFilter,
    copyJobId,
  } = useScanHistory();

  return (
    <div className="space-y-6 font-sans pb-16 selection:bg-[#FF3B3B] selection:text-white">
      {/* 1. Header */}
      <PageHeader
        icon={Clock}
        badge="SECURITY OPERATIONS"
        badgeVariant="red"
        title="Scan History & Console Logs"
        subtitle="Complete audit trail of all previous automated and manual security scans with direct one-click access to execution console output."
        breadcrumbs={[
          { label: 'Security Operations', href: '/vulnerabilities' },
          { label: 'Scan History' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing || scanLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#121620] hover:bg-white/10 border border-[#FF3B3B]/25 text-xs font-mono font-bold text-white transition-all cursor-pointer shadow-md disabled:opacity-50"
              title="Refresh scan history"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FF3B3B] ${isRefreshing || scanLoading ? 'animate-spin' : ''}`} />
              <span>Refresh History</span>
            </button>

            <Link
              to="/repositories"
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-bold text-xs uppercase tracking-wider font-mono transition-all duration-200 shadow-lg shadow-[#FF3B3B]/25"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Run New Scan</span>
            </Link>
          </div>
        }
      />

      {/* 2. Active Repository Context Banner */}
      {selectedQube && (
        <ActiveRepoBanner
          qube={selectedQube}
          totalFindingsCount={filteredHistory.reduce((acc, s) => acc + (s.totalIssues || 0), 0)}
          onSwitchRepo={() => handleSelectQubeFilter('')}
          showFindingsShortcut={true}
          showRemediationShortcut={true}
        />
      )}

      {/* 3. Metric Summary Cards */}
      <ScanHistoryMetrics metrics={metrics} />

      {/* 4. Filter Toolbar with Repository Selector */}
      <ScanHistoryFilterBar
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        selectedQubeId={selectedQubeId}
        onSelectQubeFilter={handleSelectQubeFilter}
        qubes={qubes}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        setCurrentPage={setCurrentPage}
      />

      {/* 5. Scan History Table */}
      <ScanHistoryTable
        currentItems={currentItems}
        totalScansCount={scanHistory.length}
        copiedId={copiedId}
        onCopyJobId={copyJobId}
      />

      {/* 6. Pagination */}
      {totalPages > 1 && (
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={(page) => setCurrentPage(page)}
        />
      )}
    </div>
  );
}

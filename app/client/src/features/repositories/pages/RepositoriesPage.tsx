import React from 'react';
import { Link } from 'react-router-dom';
import { FolderGit2, RotateCw } from 'lucide-react';
import PageHeader from '@/shared/components/data-display/page-header';
import { useRepositories } from '../hooks/useRepositories';
import { RepositoriesMetrics } from '../components/RepositoriesMetrics';
import { RepositoriesToolbar } from '../components/RepositoriesToolbar';
import { RepositoryGridCard } from '../components/RepositoryGridCard';
import { RepositoryListItem } from '../components/RepositoryListItem';
import { EditQubeModal } from '../components/EditQubeModal';
import { DeleteQubeModal } from '../components/DeleteQubeModal';

export default function RepositoriesPage() {
  const {
    qubes,
    findings,
    search,
    setSearch,
    viewMode,
    setViewMode,
    isRefreshing,
    triggeringQubeId,
    isLoading,
    qubeToDelete,
    setQubeToDelete,
    isDeleting,
    qubeToEdit,
    setQubeToEdit,
    editForm,
    setEditForm,
    isUpdating,
    filteredQubes,
    totalFindingsCount,
    criticalFindingsCount,
    completedScansCount,
    loadData,
    handleUpdateQube,
    handleDeleteQube,
    handleTriggerPipeline,
  } = useRepositories();

  return (
    <div className="space-y-6 pb-16 selection:bg-[#FF3B3B] selection:text-white font-sans">
      {/* 1. Page Header */}
      <PageHeader
        icon={FolderGit2}
        badge="QUBES"
        badgeVariant="red"
        title="Security Qubes & Pipeline Targets"
        subtitle="Manage connected codebases, inspect automated findings, and launch on-demand DevSecOps pipeline orchestrations."
        breadcrumbs={[{ label: 'Qubes' }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              className="px-3.5 py-2 bg-[#121620] hover:bg-white/10 border border-[#FF3B3B]/25 rounded-xl text-xs font-mono font-bold text-white transition-all flex items-center gap-2 cursor-pointer shadow-md"
            >
              <RotateCw className={`w-3.5 h-3.5 text-[#FF3B3B] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <Link
              to="/create-qube"
              className="px-5 py-2 bg-[#14080A] hover:bg-[#200C10] border border-[#FF3B3B]/45 hover:border-[#FF3B3B] text-white rounded-full text-xs font-bold uppercase tracking-wider font-mono transition-all flex items-center gap-2 shadow-[0_0_12px_rgba(255,59,59,0.25)] cursor-pointer active:scale-95"
            >
              <span className="text-[#FF3B3B] font-mono font-bold">&gt;_</span>
              <span>CREATE QUBE</span>
            </Link>
          </div>
        }
      />

      {/* 2. Top Metric Telemetry */}
      <RepositoriesMetrics
        qubesCount={qubes.length}
        completedScansCount={completedScansCount}
        totalFindingsCount={totalFindingsCount}
        criticalFindingsCount={criticalFindingsCount}
      />

      {/* 3. Search & View Mode Toolbar */}
      <RepositoriesToolbar
        search={search}
        setSearch={setSearch}
        filteredCount={filteredQubes.length}
        totalCount={qubes.length}
        viewMode={viewMode}
        setViewMode={setViewMode}
      />

      {/* 4. Grid View */}
      {viewMode === 'grid' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 overflow-visible">
          {filteredQubes.map((qube, index) => (
            <RepositoryGridCard
              key={qube.id || index}
              qube={qube}
              index={index}
              findings={findings}
              isTriggering={triggeringQubeId === qube.id}
              onTriggerPipeline={handleTriggerPipeline}
              onEdit={(q) => {
                setEditForm({
                  qubeName: q.qubeName || q.name || '',
                  description: q.description || '',
                });
                setQubeToEdit(q);
              }}
              onDelete={(q) => setQubeToDelete(q)}
            />
          ))}
        </div>
      )}

      {/* 5. List View */}
      {viewMode === 'list' && (
        <div className="space-y-3 overflow-visible">
          {filteredQubes.map((qube, index) => (
            <RepositoryListItem
              key={qube.id || index}
              qube={qube}
              index={index}
              findings={findings}
              isTriggering={triggeringQubeId === qube.id}
              onTriggerPipeline={handleTriggerPipeline}
              onEdit={(q) => {
                setEditForm({
                  qubeName: q.qubeName || q.name || '',
                  description: q.description || '',
                });
                setQubeToEdit(q);
              }}
              onDelete={(q) => setQubeToDelete(q)}
            />
          ))}
        </div>
      )}

      {/* 6. Empty State */}
      {!isLoading && filteredQubes.length === 0 && (
        <div className="py-20 text-center space-y-3 bg-[#0A0D14] border border-white/10 rounded-2xl">
          <FolderGit2 className="w-12 h-12 text-[#52525B] mx-auto" />
          <h3 className="text-base font-bold text-white">No repositories matched your search</h3>
          <p className="text-xs text-[#71717A] max-w-md mx-auto">
            Try adjusting your search criteria, or import a new Git repository into your JQube DevSecOps workspace.
          </p>
          <div className="pt-2">
            <Link
              to="/create-qube"
              className="inline-flex items-center gap-2 px-5 py-2 bg-[#14080A] hover:bg-[#200C10] border border-[#FF3B3B]/45 hover:border-[#FF3B3B] text-white text-xs font-bold rounded-full shadow-[0_0_12px_rgba(255,59,59,0.25)] hover:brightness-110 transition-all font-mono"
            >
              <span className="text-[#FF3B3B] font-mono font-bold">&gt;_</span>
              <span>CREATE QUBE</span>
            </Link>
          </div>
        </div>
      )}

      {/* 7. Edit Modal */}
      <EditQubeModal
        qubeToEdit={qubeToEdit}
        editForm={editForm}
        setEditForm={setEditForm}
        isUpdating={isUpdating}
        onClose={() => setQubeToEdit(null)}
        onSubmit={handleUpdateQube}
      />

      {/* 8. Delete Modal */}
      <DeleteQubeModal
        qubeToDelete={qubeToDelete}
        isDeleting={isDeleting}
        onClose={() => setQubeToDelete(null)}
        onConfirm={handleDeleteQube}
      />
    </div>
  );
}

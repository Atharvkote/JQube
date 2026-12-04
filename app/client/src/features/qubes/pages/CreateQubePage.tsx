import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { PackagePlus, Search, RefreshCw, AlertCircle, Package } from 'lucide-react';
import { useApp } from '@/shared/hooks/useApp';
import { useCreateQube } from '../hooks/useCreateQube';
import { RepoListItem } from '../components/CreateQube/RepoListItem';
import { ConfigureQubeModal } from '../components/CreateQube/ConfigureQubeModal';
import { QubeWorkspaceCoreCard } from '../components/CreateQube/QubeWorkspaceCoreCard';
import { QubeProvisioningLoader } from '../components/CreateQube/QubeProvisioningLoader';
import { QubeSuccessScreen } from '../components/CreateQube/QubeSuccessScreen';

export default function CreateQubePage() {
  const { githubProfile, user } = useApp();
  const {
    step,
    filteredRepos,
    loadingRepos,
    repoError,
    searchQuery,
    setSearchQuery,
    importing,
    importedRepoName,
    createdQube,
    visibleCount,
    setVisibleCount,
    repoStats,
    configuringRepo,
    setConfiguringRepo,
    importProgress,
    importStepIndex,
    terminalLogs,
    loadRepos,
    handleImport,
    handleReset,
  } = useCreateQube();

  return (
    <div className="max-w-7xl mx-auto w-full pt-2 sm:pt-4 text-white relative">
      {/* Background Cyber Ambient Glows */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-[#FF3B3B]/[0.03] rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="absolute inset-0 bg-[radial-gradient(#FF3B3B_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.025] pointer-events-none -z-10" />

      {/* Step 1: Select Repository */}
      {step === 'select' && (
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 min-h-[600px]">
          {/* Left Column: Repository Browser */}
          <div className="w-full lg:w-[62%] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                  <PackagePlus className="w-5 h-5 text-[#FF3B3B]" />
                  Create Qube
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Connect your GitHub projects to provision a real-time DevSecOps Qube.
                </p>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#121620] border border-white/[0.08] text-xs font-mono text-zinc-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>GitHub Connected</span>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
              <div className="flex items-center px-3 py-1.5 bg-[#0D1017] border border-white/[0.08] rounded-xl text-white text-xs w-full sm:w-44 shrink-0 font-mono">
                {githubProfile?.avatarUrl && (
                  <img
                    src={githubProfile.avatarUrl}
                    alt={user?.name || 'avatar'}
                    className="w-5 h-5 rounded-md mr-2"
                  />
                )}
                <span className="truncate font-semibold text-zinc-200">
                  {user?.username || 'Authenticated'}
                </span>
              </div>

              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by repository name, owner or topic..."
                  className="w-full pl-9 pr-4 py-2 bg-[#0D1017] border border-white/[0.08] rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FF3B3B]/50 transition-all font-mono"
                />
              </div>

              <button
                onClick={loadRepos}
                disabled={loadingRepos}
                className="px-3 py-2 rounded-xl bg-[#121620] border border-white/[0.08] text-zinc-400 hover:text-white hover:border-[#FF3B3B]/30 transition-all flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                title="Refresh Repositories"
              >
                <RefreshCw className={`w-4 h-4 ${loadingRepos ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Repositories Container */}
            <div className="flex-1 border border-white/[0.08] rounded-xl bg-[#090C12] p-3 overflow-y-auto custom-scrollbar relative shadow-xl min-h-[420px]">
              {loadingRepos && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#090C12]/90 backdrop-blur-sm z-10 rounded-xl">
                  <div className="flex flex-col items-center">
                    <div className="w-8 h-8 border-2 border-t-[#FF3B3B] border-r-transparent border-b-[#FF3B3B]/30 border-l-transparent rounded-full animate-spin mb-3" />
                    <p className="text-xs font-mono text-zinc-400">Querying GitHub API...</p>
                  </div>
                </div>
              )}

              {!loadingRepos && repoError && (
                <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
                  <AlertCircle className="w-8 h-8 text-[#FF3B3B]" />
                  <p className="text-xs font-semibold text-white">{repoError}</p>
                  <button
                    onClick={loadRepos}
                    className="px-3 py-1.5 rounded-lg bg-[#FF3B3B]/10 border border-[#FF3B3B]/30 text-xs font-mono font-bold text-[#FF3B3B]"
                  >
                    Retry
                  </button>
                </div>
              )}

              {!loadingRepos && !repoError && filteredRepos.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
                  <Package className="w-8 h-8 text-zinc-600" />
                  <p className="text-sm font-semibold text-white">No repositories found</p>
                  <p className="text-xs text-zinc-500">
                    Try adjusting your search query or verify imported repositories.
                  </p>
                </div>
              )}

              {!loadingRepos && !repoError && (
                <>
                  {filteredRepos.slice(0, visibleCount).map((repo) => (
                    <RepoListItem
                      key={repo.id}
                      repo={repo}
                      onSelect={(r) => setConfiguringRepo(r)}
                      importing={importing}
                      githubProfile={githubProfile}
                    />
                  ))}

                  {filteredRepos.length > visibleCount && (
                    <div className="flex justify-center mt-4 mb-2">
                      <button
                        onClick={() => setVisibleCount((prev) => prev + 6)}
                        className="px-6 py-2 cursor-pointer w-full rounded-lg bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 hover:border-[#FF3B3B]/60 text-zinc-300 hover:text-white transition-all text-xs font-mono font-bold uppercase tracking-wider"
                      >
                        Load More Repositories ({filteredRepos.length - visibleCount} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right Column: Platform Specifications */}
          <QubeWorkspaceCoreCard repoStats={repoStats} />
        </div>
      )}

      {/* Step 2: Provisioning Loader */}
      <AnimatePresence mode="wait">
        {step === 'importing' && (
          <QubeProvisioningLoader
            importedRepoName={importedRepoName}
            importProgress={importProgress}
            importStepIndex={importStepIndex}
            terminalLogs={terminalLogs}
          />
        )}

        {/* Step 3: Success Screen */}
        {step === 'success' && (
          <QubeSuccessScreen
            createdQube={createdQube}
            importedRepoName={importedRepoName}
            onReset={handleReset}
          />
        )}
      </AnimatePresence>

      {/* Configure Qube Modal */}
      <AnimatePresence>
        {configuringRepo && (
          <ConfigureQubeModal
            repo={configuringRepo}
            onConfirm={(r, name) => {
              setConfiguringRepo(null);
              handleImport(r, name);
            }}
            onClose={() => setConfiguringRepo(null)}
            importing={importing}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

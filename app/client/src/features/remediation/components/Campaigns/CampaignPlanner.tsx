import React from 'react';
import {
  Search,
  RefreshCw,
  ShieldCheck,
  CheckSquare,
  Square,
  FileCode,
  ShieldAlert,
  Layers,
  Bot,
  Zap,
} from 'lucide-react';
import { GroupedFindingItem, ScopeSummary } from '../../types/campaign.types';

interface CampaignPlannerProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  severityFilter: string;
  setSeverityFilter: (sev: string) => void;
  groupBy: 'file' | 'rule' | 'flat';
  setGroupBy: (mode: 'file' | 'rule' | 'flat') => void;
  selectAllFiltered: () => void;
  clearSelection: () => void;
  filteredFindings: GroupedFindingItem[];
  selectedFindingIds: Set<string>;
  loadingFindings: boolean;
  findingsGroupedByFile: Record<string, GroupedFindingItem[]>;
  findingsGroupedByRule: Record<string, GroupedFindingItem[]>;
  toggleSelectFinding: (id: string) => void;
  scopeSummary: ScopeSummary;
  campaignName: string;
  setCampaignName: (name: string) => void;
  modelProvider: string;
  setModelProvider: (provider: string) => void;
  instructionOverride: string;
  setInstructionOverride: (ins: string) => void;
  handleLaunchCampaign: () => void;
  isLaunching: boolean;
  repositoryFingerprint?: any;
}

export const CampaignPlanner: React.FC<CampaignPlannerProps> = ({
  searchQuery,
  setSearchQuery,
  severityFilter,
  setSeverityFilter,
  groupBy,
  setGroupBy,
  selectAllFiltered,
  clearSelection,
  filteredFindings,
  selectedFindingIds,
  loadingFindings,
  findingsGroupedByFile,
  findingsGroupedByRule,
  toggleSelectFinding,
  scopeSummary,
  campaignName,
  setCampaignName,
  modelProvider,
  setModelProvider,
  instructionOverride,
  setInstructionOverride,
  handleLaunchCampaign,
  isLaunching,
  repositoryFingerprint,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Panel: Grouped Findings Selector (8 Cols) */}
      <div className="lg:col-span-8 space-y-4">
        {/* Phase 2: Repository Intelligence Profile Banner */}
        {repositoryFingerprint && (
          <div className="bg-[#0B0E14] border border-blue-900/40 rounded-2xl p-4 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-950/60 border border-blue-800/60 flex items-center justify-center text-blue-400">
                <Bot className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white flex items-center gap-2">
                  Repository Intelligence
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-blue-950 text-blue-400 border border-blue-800">
                    {repositoryFingerprint.commit_sha ? repositoryFingerprint.commit_sha.slice(0, 7) : 'HEAD'}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 flex flex-wrap gap-2">
                  {repositoryFingerprint.languages && Object.keys(repositoryFingerprint.languages).length > 0 && (
                    <span>Langs: {Object.keys(repositoryFingerprint.languages).join(', ')}</span>
                  )}
                  {repositoryFingerprint.frameworks && repositoryFingerprint.frameworks.length > 0 && (
                    <span>• Frameworks: {repositoryFingerprint.frameworks.join(', ')}</span>
                  )}
                  {repositoryFingerprint.authentication_strategy && repositoryFingerprint.authentication_strategy !== 'UNKNOWN' && (
                    <span>• Auth: {repositoryFingerprint.authentication_strategy}</span>
                  )}
                </div>
              </div>
            </div>
            {repositoryFingerprint.existing_security_controls && repositoryFingerprint.existing_security_controls.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {repositoryFingerprint.existing_security_controls.map((ctrl: string) => (
                  <span key={ctrl} className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-950/60 text-emerald-400 border border-emerald-800/60">
                    {ctrl}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-4 shadow-xl">
          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/60">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter findings by file path, vulnerability title, or rule ID..."
                className="w-full bg-[#121620] border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#FF3B3B]/60 placeholder:text-zinc-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="bg-[#121620] border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-300 focus:outline-none focus:border-[#FF3B3B]/60"
              >
                <option value="ALL">All Severities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>

              <div className="flex items-center bg-[#121620] rounded-lg border border-zinc-800 p-0.5">
                <button
                  onClick={() => setGroupBy('file')}
                  className={`px-2 py-1 text-xs rounded font-medium ${
                    groupBy === 'file' ? 'bg-[#FF3B3B]/20 text-[#FF3B3B]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Group by Target File"
                >
                  By File
                </button>
                <button
                  onClick={() => setGroupBy('rule')}
                  className={`px-2 py-1 text-xs rounded font-medium ${
                    groupBy === 'rule' ? 'bg-[#FF3B3B]/20 text-[#FF3B3B]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Group by Security Rule"
                >
                  By Rule
                </button>
                <button
                  onClick={() => setGroupBy('flat')}
                  className={`px-2 py-1 text-xs rounded font-medium ${
                    groupBy === 'flat' ? 'bg-[#FF3B3B]/20 text-[#FF3B3B]' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Flat list"
                >
                  Flat
                </button>
              </div>
            </div>
          </div>

          {/* Selection Summary Actions */}
          <div className="flex items-center justify-between pt-3 pb-2 text-xs text-zinc-400">
            <div className="flex items-center gap-2">
              <button
                onClick={selectAllFiltered}
                className="text-xs text-zinc-300 hover:text-[#FF3B3B] underline underline-offset-4"
              >
                Select All ({filteredFindings.length})
              </button>
              <span>•</span>
              <button onClick={clearSelection} className="text-xs text-zinc-400 hover:text-zinc-200">
                Clear Selection
              </button>
            </div>
            <div>
              <span className="font-semibold text-white">{selectedFindingIds.size}</span> selected
            </div>
          </div>

          {/* Findings Content */}
          {loadingFindings ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3">
              <RefreshCw className="w-6 h-6 text-[#FF3B3B] animate-spin" />
              <p className="text-xs text-zinc-500">Loading security findings from scans...</p>
            </div>
          ) : filteredFindings.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto opacity-70" />
              <h3 className="text-sm font-semibold text-zinc-200">No security findings found</h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                No open vulnerabilities match the current filter. Run a scan on your Qube repositories to identify findings.
              </p>
            </div>
          ) : groupBy === 'file' ? (
            /* Grouped by File View */
            <div className="space-y-3 mt-2">
              {Object.entries(findingsGroupedByFile).map(([filePath, items]) => {
                const allSelectedInFile = items.every((item) => selectedFindingIds.has(item.id));
                const someSelected =
                  items.some((item) => selectedFindingIds.has(item.id)) && !allSelectedInFile;

                return (
                  <div
                    key={filePath}
                    className="border border-zinc-800/80 bg-[#121620]/60 rounded-xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#0F1117] border-b border-zinc-800/60">
                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() => {
                            const newIds = new Set(selectedFindingIds);
                            if (allSelectedInFile) {
                              items.forEach((i) => newIds.delete(i.id));
                            } else {
                              items.forEach((i) => newIds.add(i.id));
                            }
                            newIds.forEach((id) => toggleSelectFinding(id));
                          }}
                          className="text-zinc-400 hover:text-white"
                        >
                          {allSelectedInFile ? (
                            <CheckSquare className="w-4 h-4 text-[#FF3B3B]" />
                          ) : someSelected ? (
                            <Square className="w-4 h-4 text-[#FF3B3B]/60" />
                          ) : (
                            <Square className="w-4 h-4 text-zinc-600" />
                          )}
                        </button>
                        <FileCode className="w-4 h-4 text-zinc-400" />
                        <span className="text-xs font-mono font-medium text-zinc-200">{filePath}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                          {items.length} {items.length === 1 ? 'finding' : 'findings'}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-zinc-800/40">
                      {items.map((finding) => {
                        const isChecked = selectedFindingIds.has(finding.id);
                        return (
                          <div
                            key={finding.id}
                            onClick={() => toggleSelectFinding(finding.id)}
                            className={`flex items-center justify-between px-3.5 py-2 cursor-pointer transition-colors ${
                              isChecked ? 'bg-[#FF3B3B]/5' : 'hover:bg-zinc-800/30'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="w-3.5 h-3.5 rounded border-zinc-700 bg-zinc-900 text-[#FF3B3B] focus:ring-0 cursor-pointer"
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-medium text-zinc-200">
                                    {finding.title}
                                  </span>
                                  <span className="text-[10px] font-mono text-zinc-500">
                                    Line {finding.lineNumber}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[10px] font-mono text-zinc-400">
                                    {finding.ruleId}
                                  </span>
                                  <span className="text-zinc-600">•</span>
                                  <span className="text-[10px] text-zinc-500">{finding.toolName}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${
                                  finding.severity.toUpperCase() === 'CRITICAL'
                                    ? 'bg-rose-950/80 text-rose-400 border border-rose-800'
                                    : finding.severity.toUpperCase() === 'HIGH'
                                    ? 'bg-amber-950/80 text-amber-400 border border-amber-800'
                                    : 'bg-blue-950/80 text-blue-400 border border-blue-800'
                                }`}
                              >
                                {finding.severity}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : groupBy === 'rule' ? (
            /* Grouped by Rule View */
            <div className="space-y-3 mt-2">
              {Object.entries(findingsGroupedByRule).map(([ruleName, items]) => {
                return (
                  <div
                    key={ruleName}
                    className="border border-zinc-800/80 bg-[#121620]/60 rounded-xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#0F1117] border-b border-zinc-800/60">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-[#FF3B3B]" />
                        <span className="text-xs font-mono font-bold text-zinc-200">{ruleName}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                          {items.length} instances
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-zinc-800/40">
                      {items.map((finding) => (
                        <div
                          key={finding.id}
                          onClick={() => toggleSelectFinding(finding.id)}
                          className="flex items-center justify-between px-3.5 py-2 hover:bg-zinc-800/30 cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={selectedFindingIds.has(finding.id)}
                              onChange={() => {}}
                              className="w-3.5 h-3.5 rounded border-zinc-700 bg-zinc-900 text-[#FF3B3B] focus:ring-0"
                            />
                            <div>
                              <div className="text-xs text-zinc-200 font-mono">{finding.filePath}</div>
                              <div className="text-[10px] text-zinc-500">Line {finding.lineNumber}</div>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              finding.severity.toUpperCase() === 'CRITICAL'
                                ? 'bg-rose-950 text-rose-400'
                                : 'bg-amber-950 text-amber-400'
                            }`}
                          >
                            {finding.severity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Flat List View */
            <div className="divide-y divide-zinc-800/40 mt-2">
              {filteredFindings.map((finding) => (
                <div
                  key={finding.id}
                  onClick={() => toggleSelectFinding(finding.id)}
                  className="flex items-center justify-between py-2.5 px-3 hover:bg-zinc-800/30 rounded-lg cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedFindingIds.has(finding.id)}
                      onChange={() => {}}
                      className="w-3.5 h-3.5 rounded border-zinc-700 bg-zinc-900 text-[#FF3B3B] focus:ring-0"
                    />
                    <div>
                      <div className="text-xs font-medium text-zinc-200">{finding.title}</div>
                      <div className="text-[10px] font-mono text-zinc-500">
                        {finding.filePath}:{finding.lineNumber} • {finding.ruleId}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      finding.severity.toUpperCase() === 'CRITICAL'
                        ? 'bg-rose-950 text-rose-400'
                        : 'bg-amber-950 text-amber-400'
                    }`}
                  >
                    {finding.severity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Panel: Campaign Configuration & Scope Calculator (4 Cols) */}
      <div className="lg:col-span-4 space-y-4">
        {/* Scope Summary Box */}
        <div className="bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-center gap-2 border-b border-zinc-800/80 pb-3">
            <Layers className="w-4 h-4 text-[#FF3B3B]" />
            <h2 className="text-sm font-semibold text-white">Campaign Pre-Flight Scope</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#121620] border border-zinc-800 p-3 rounded-xl">
              <div className="text-[11px] text-zinc-400">Findings Selected</div>
              <div className="text-xl font-bold font-mono text-white mt-1">
                {scopeSummary.totalFindings}
              </div>
            </div>
            <div className="bg-[#121620] border border-zinc-800 p-3 rounded-xl">
              <div className="text-[11px] text-zinc-400">Files Affected</div>
              <div className="text-xl font-bold font-mono text-white mt-1">
                {scopeSummary.uniqueFiles}
              </div>
            </div>
          </div>

          {/* Severity breakdown pill bar */}
          <div className="space-y-1.5">
            <div className="text-[11px] text-zinc-400">Risk Profile:</div>
            <div className="flex items-center gap-1.5 text-xs font-mono">
              {scopeSummary.critical > 0 && (
                <span className="px-2 py-0.5 bg-rose-950 text-rose-400 border border-rose-800 rounded">
                  {scopeSummary.critical} Critical
                </span>
              )}
              {scopeSummary.high > 0 && (
                <span className="px-2 py-0.5 bg-amber-950 text-amber-400 border border-amber-800 rounded">
                  {scopeSummary.high} High
                </span>
              )}
              {scopeSummary.medium > 0 && (
                <span className="px-2 py-0.5 bg-blue-950 text-blue-400 border border-blue-800 rounded">
                  {scopeSummary.medium} Med
                </span>
              )}
              {scopeSummary.totalFindings === 0 && (
                <span className="text-zinc-500 text-xs italic">Select findings to calculate</span>
              )}
            </div>
          </div>

          <div className="bg-[#121620] border border-zinc-800/60 p-3 rounded-xl space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Est. LLM Context:</span>
              <span className="font-mono text-zinc-200">
                ~{scopeSummary.estimatedTokens.toLocaleString()} tokens
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Evidence Gate Strategy:</span>
              <span className="font-mono text-emerald-400 font-medium">4 Checks + SHA-256</span>
            </div>
          </div>
        </div>

        {/* Campaign Parameters Form */}
        <div className="bg-[#0B0E14] border border-zinc-800/80 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-center gap-2 border-b border-zinc-800/80 pb-3">
            <Bot className="w-4 h-4 text-[#FF3B3B]" />
            <h2 className="text-sm font-semibold text-white">R-Agent Synthesis Config</h2>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Campaign Name</label>
              <input
                type="text"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                className="w-full bg-[#121620] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#FF3B3B]"
                placeholder="e.g. Q4 Security Sprint: Core Vulnerability Fixes"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">AI Remediation Engine</label>
              <select
                value={modelProvider}
                onChange={(e) => setModelProvider(e.target.value)}
                className="w-full bg-[#121620] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#FF3B3B]"
              >
                <option value="ragent-expert-v1">R-Agent Multi-Agent Expert (Gemini 1.5 Pro)</option>
                <option value="ragent-gemini-flash">R-Agent Fast Synthesis (Gemini 1.5 Flash)</option>
                <option value="ragent-ollama-local">R-Agent Local Sovereign (Ollama Llama-3)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Custom Architectural Instructions
              </label>
              <textarea
                value={instructionOverride}
                onChange={(e) => setInstructionOverride(e.target.value)}
                rows={3}
                className="w-full bg-[#121620] border border-zinc-800 rounded-lg p-2.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-[#FF3B3B] placeholder:text-zinc-600"
                placeholder="e.g. Enforce Spring Security 6 best practices, use PreAuthorize annotations, avoid breaking existing unit tests."
              />
            </div>

            <button
              onClick={handleLaunchCampaign}
              disabled={isLaunching || selectedFindingIds.size === 0}
              className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-[#FF3B3B] to-[#D92B2B] hover:opacity-95 text-white font-semibold text-xs rounded-xl shadow-lg shadow-[#FF3B3B]/25 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {isLaunching ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Synthesizing Multi-Finding Remediation...</span>
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4 fill-white" />
                  <span>Launch Campaign ({selectedFindingIds.size} Findings)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

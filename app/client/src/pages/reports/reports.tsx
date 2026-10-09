// JQube — Executive Security Assessment & Reporting Page (TSX)
// Connects to real SecurityReport endpoints, dynamic charts, and live HTML/CSV exports

import { useState, useEffect } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Download,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  GitCommit,
  GitBranch,
  Layers,
  Flame,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { qubeService } from '@/services/qube-service';
import { remediationService, SecurityReport } from '@/services/remediation-service';
import { toast } from 'sonner';

export default function Reports() {
  const [scans, setScans] = useState<any[]>([]);
  const [selectedScanId, setSelectedScanId] = useState<string>('');
  const [report, setReport] = useState<SecurityReport | null>(null);
  const [loadingScans, setLoadingScans] = useState<boolean>(true);
  const [loadingReport, setLoadingReport] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);

  // Load all scans
  useEffect(() => {
    async function loadScans() {
      setLoadingScans(true);
      try {
        const scanList = await qubeService.getAllScans();
        setScans(scanList);
        if (scanList && scanList.length > 0) {
          const firstId = scanList[0].jobId || scanList[0].id;
          setSelectedScanId(firstId);
        }
      } catch (err: any) {
        console.error('Failed to load scans:', err);
        toast.error('Failed to load scans from server');
      } finally {
        setLoadingScans(false);
      }
    }
    loadScans();
  }, []);

  // When selected scan changes, load full security report
  useEffect(() => {
    if (!selectedScanId) {
      setReport(null);
      return;
    }

    async function loadReport() {
      setLoadingReport(true);
      try {
        const data = await remediationService.getSecurityReport(selectedScanId);
        setReport(data);
      } catch (err: any) {
        console.error('Failed to fetch security report:', err);
        toast.error(err.response?.data?.message || 'Failed to fetch security report for this scan');
      } finally {
        setLoadingReport(false);
      }
    }

    loadReport();
  }, [selectedScanId]);

  const handleDownloadHtml = () => {
    if (!selectedScanId) return;
    const url = remediationService.getHtmlReportUrl(selectedScanId);
    window.open(url, '_blank');
    toast.success('Downloading standalone HTML Security Report...');
  };

  const handleDownloadCsv = () => {
    if (!selectedScanId) return;
    const url = remediationService.getCsvReportUrl(selectedScanId);
    window.open(url, '_blank');
    toast.success('Exporting CSV findings data...');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Description */}
      <div className="p-6 bg-[#151922] border border-[#FF3B3B]/20 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-2xl">
        <div>
          <h2 className="text-lg font-bold text-white tracking-wide flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#FF3B3B]" /> Executive Security Assessment & Reporting
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed max-w-2xl">
            Generate authoritative security audit reports and data exports across SAST, Secrets, and Software Supply Chain dependencies with CVE/CWE intelligence and remediation metrics.
          </p>
        </div>

        {/* Scan Selector */}
        <div className="flex items-center gap-2 bg-[#0E121A] p-2 rounded-xl border border-white/5">
          <span className="text-xs text-[#71717A] font-mono">Scan Job:</span>
          {loadingScans ? (
            <span className="text-xs text-[#A1A1AA] font-mono flex items-center gap-1.5">
              <RefreshCw className="w-3 h-3 animate-spin" /> Loading scans...
            </span>
          ) : (
            <select
              value={selectedScanId}
              onChange={(e) => setSelectedScanId(e.target.value)}
              className="bg-[#151922] text-xs text-white border border-[#FF3B3B]/20 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#FF3B3B] font-mono"
            >
              {scans.map((s: any) => {
                const sId = s.jobId || s.id;
                const repo = s.qubeName || 'Qube';
                const date = s.createdAt ? new Date(s.createdAt).toLocaleDateString() : '';
                return (
                  <option key={sId} value={sId}>
                    {repo} — {sId.substring(0, 8)} ({date})
                  </option>
                );
              })}
            </select>
          )}
        </div>
      </div>

      {loadingReport ? (
        <div className="py-24 text-center text-xs text-[#71717A] flex items-center justify-center gap-2 font-mono bg-[#151922] rounded-2xl border border-white/5">
          <RefreshCw className="w-4 h-4 animate-spin text-[#FF3B3B]" /> Compiling real security report and intelligence...
        </div>
      ) : !report ? (
        <div className="p-12 text-center bg-[#151922] border border-white/5 rounded-2xl text-xs text-[#71717A] font-mono">
          No security report available for this scan. Select another scan job above.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Executive Overview Banner */}
          <div className="bg-[#151922] border border-white/5 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-white bg-[#0E121A] border border-white/10 px-2.5 py-1 rounded-lg">
                    {report.qubeName}
                  </span>
                  <span className="flex items-center gap-1 text-xs font-mono text-[#A1A1AA]">
                    <GitBranch className="w-3.5 h-3.5 text-[#71717A]" /> {report.branch}
                  </span>
                  <span className="flex items-center gap-1 text-xs font-mono text-[#71717A]">
                    <GitCommit className="w-3.5 h-3.5" /> {report.commitSha?.substring(0, 8)}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-2">Executive Summary</h3>
                <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed max-w-4xl">
                  {report.executiveSummary}
                </p>
              </div>

              {/* Action Buttons: Download HTML & CSV */}
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  onClick={handleDownloadHtml}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#FF3B3B] hover:bg-[#E03434] rounded-xl transition-all shadow-lg shadow-[#FF3B3B]/20"
                >
                  <Download className="w-3.5 h-3.5" /> HTML Report
                </button>
                <button
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0E121A] hover:bg-white/5 border border-white/10 rounded-xl transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> Export CSV
                </button>
              </div>
            </div>

            {/* Metrics Dashboard Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-2 text-xs font-mono">
              <div className="bg-[#0E121A] p-3 rounded-xl border border-white/5">
                <span className="text-[#71717A] text-[10px] block uppercase">Overall Risk</span>
                <span
                  className={`font-bold text-sm ${
                    report.overallRiskRating === 'CRITICAL'
                      ? 'text-rose-400'
                      : report.overallRiskRating === 'HIGH'
                      ? 'text-[#FF3B3B]'
                      : report.overallRiskRating === 'MEDIUM'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {report.overallRiskRating}
                </span>
              </div>
              <div className="bg-[#0E121A] p-3 rounded-xl border border-white/5">
                <span className="text-[#71717A] text-[10px] block uppercase">Total Findings</span>
                <span className="text-white font-bold text-sm">{report.totalFindings}</span>
              </div>
              <div className="bg-[#0E121A] p-3 rounded-xl border border-white/5">
                <span className="text-[#71717A] text-[10px] block uppercase">Critical / High</span>
                <span className="text-[#FF3B3B] font-bold text-sm">
                  {report.criticalCount} / {report.highCount}
                </span>
              </div>
              <div className="bg-[#0E121A] p-3 rounded-xl border border-white/5">
                <span className="text-[#71717A] text-[10px] block uppercase">Confirmed Exploit</span>
                <span className="text-rose-400 font-bold text-sm">{report.confirmedVulnerabilitiesCount}</span>
              </div>
              <div className="bg-[#0E121A] p-3 rounded-xl border border-white/5">
                <span className="text-[#71717A] text-[10px] block uppercase">Patches Verified</span>
                <span className="text-emerald-400 font-bold text-sm">{report.verifiedPatchesCount}</span>
              </div>
              <div className="bg-[#0E121A] p-3 rounded-xl border border-white/5">
                <span className="text-[#71717A] text-[10px] block uppercase">Unresolved</span>
                <span className="text-amber-400 font-bold text-sm">{report.unresolvedCount}</span>
              </div>
            </div>
          </div>

          {/* Severity & Scanner Breakdown Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Severity Distribution */}
            <div className="bg-[#151922] border border-white/5 rounded-2xl p-5 shadow-xl space-y-4">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#FF3B3B]" /> Findings by Severity
              </h4>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-rose-400 font-mono font-semibold">Critical</span>
                  <span className="text-white font-mono font-bold">{report.criticalCount}</span>
                </div>
                <div className="w-full bg-[#0E121A] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-rose-500 h-full rounded-full"
                    style={{ width: `${report.totalFindings > 0 ? (report.criticalCount / report.totalFindings) * 100 : 0}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#FF3B3B] font-mono font-semibold">High</span>
                  <span className="text-white font-mono font-bold">{report.highCount}</span>
                </div>
                <div className="w-full bg-[#0E121A] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#FF3B3B] h-full rounded-full"
                    style={{ width: `${report.totalFindings > 0 ? (report.highCount / report.totalFindings) * 100 : 0}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-amber-400 font-mono font-semibold">Medium</span>
                  <span className="text-white font-mono font-bold">{report.mediumCount}</span>
                </div>
                <div className="w-full bg-[#0E121A] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-amber-400 h-full rounded-full"
                    style={{ width: `${report.totalFindings > 0 ? (report.mediumCount / report.totalFindings) * 100 : 0}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-blue-400 font-mono font-semibold">Low & Info</span>
                  <span className="text-white font-mono font-bold">{report.lowCount + report.infoCount}</span>
                </div>
                <div className="w-full bg-[#0E121A] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-400 h-full rounded-full"
                    style={{ width: `${report.totalFindings > 0 ? ((report.lowCount + report.infoCount) / report.totalFindings) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Scanner Tool Runs */}
            <div className="bg-[#151922] border border-white/5 rounded-2xl p-5 shadow-xl space-y-4">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" /> Scanner Engine Distribution
              </h4>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-[#0E121A] p-4 rounded-xl border border-white/5">
                  <span className="text-xs text-[#71717A] font-mono block">Semgrep (SAST)</span>
                  <span className="text-xl font-bold text-white font-mono mt-1 block">{report.semgrepCount}</span>
                  <span className="text-[10px] text-emerald-400 mt-1 block font-mono">Code Flaws</span>
                </div>
                <div className="bg-[#0E121A] p-4 rounded-xl border border-white/5">
                  <span className="text-xs text-[#71717A] font-mono block">Gitleaks</span>
                  <span className="text-xl font-bold text-white font-mono mt-1 block">{report.gitleaksCount}</span>
                  <span className="text-[10px] text-[#FF3B3B] mt-1 block font-mono">Hardcoded Keys</span>
                </div>
                <div className="bg-[#0E121A] p-4 rounded-xl border border-white/5">
                  <span className="text-xs text-[#71717A] font-mono block">Trivy (SCA)</span>
                  <span className="text-xl font-bold text-white font-mono mt-1 block">{report.trivyCount}</span>
                  <span className="text-[10px] text-amber-400 mt-1 block font-mono">Dependency CVEs</span>
                </div>
              </div>

              <div className="p-3 bg-[#0E121A] rounded-xl border border-white/5 flex items-center justify-between text-xs font-mono">
                <span className="text-[#71717A]">Report Timestamp:</span>
                <span className="text-white">{new Date(report.reportGeneratedAt).toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

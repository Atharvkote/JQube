import React from 'react';
import { Activity, RotateCw, Boxes } from 'lucide-react';
import PageHeader from '@/shared/components/data-display/page-header';
import { useScanners } from '../hooks/useScanners';
import { ScannerStatusBanner } from '../components/ScannerStatusBanner';
import { ScannerEngineCard } from '../components/ScannerEngineCard';
import { ScannerDeepInspection } from '../components/ScannerDeepInspection';

export default function ScannersPage() {
  const {
    engines,
    selectedEngine,
    setSelectedEngine,
    isRefreshing,
    copiedKey,
    systemHealth,
    checkHealth,
    copyToClipboard,
  } = useScanners();

  return (
    <div className="space-y-6 pb-16 selection:bg-[#FF3B3B] selection:text-white font-sans">
      {/* 1. Header */}
      <PageHeader
        icon={Activity}
        badge="SECURITY OPERATIONS"
        badgeVariant="red"
        title="Security Scanners & Execution Runtime"
        subtitle="Real-time operational status, Docker-isolated execution environments, engine versions, and security coverage for JQube automated scanner engines."
        breadcrumbs={[
          { label: 'Security Operations', href: '/vulnerabilities' },
          { label: 'Scanners & Engines' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={checkHealth}
              disabled={isRefreshing}
              className="px-3.5 py-2 bg-[#121620] hover:bg-white/10 border border-[#FF3B3B]/25 rounded-xl text-xs font-mono font-bold text-white transition-all flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
            >
              <RotateCw className={`w-3.5 h-3.5 text-[#FF3B3B] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Probing Engines…' : 'Probe Scanner Health'}</span>
            </button>
          </div>
        }
      />

      {/* 2. Global Status & Environment Banner */}
      <ScannerStatusBanner
        systemHealth={systemHealth}
        activeCount={engines.length}
      />

      {/* 3. Installed Security Scanner Engines Cards */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-2">
            <Boxes className="w-4 h-4 text-[#FF3B3B]" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
              Installed Security Scanner Engines ({engines.length})
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#71717A]">
            Click any engine to inspect its container environment &amp; rule coverage
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {engines.map((engine) => (
            <ScannerEngineCard
              key={engine.id}
              engine={engine}
              isSelected={selectedEngine.id === engine.id}
              onSelect={() => setSelectedEngine(engine)}
            />
          ))}
        </div>
      </div>

      {/* 4. Deep Inspection Panel for Selected Scanner */}
      <ScannerDeepInspection
        engine={selectedEngine}
        copiedKey={copiedKey}
        onCopyCommand={copyToClipboard}
      />
    </div>
  );
}

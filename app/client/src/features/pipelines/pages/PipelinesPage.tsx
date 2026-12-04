// JQube — Pipelines & Recent Runs Catalog Overview Page (TSX)

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { pipelineService } from '../services/pipeline.service';
import { qubeService } from '@/features/qubes/services/qube.service';
import {
  PipelineCatalogTable,
  ConfiguredPipelineDisplay,
} from '../components/PipelineCatalogTable';
import { QubePipelineModel, StageStatus } from '../types/pipeline.types';

export default function PipelinesPage() {
  const navigate = useNavigate();

  const [pipelines, setPipelines] = useState<QubePipelineModel[]>([]);
  const [qubes, setQubes] = useState<any[]>([]);
  const [scans, setScans] = useState<any[]>([]);
  const [findings, setFindings] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Filters
  const [catalogFilter, setCatalogFilter] = useState<'all' | 'active' | 'with-runs'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rowDensity, setRowDensity] = useState<'S' | 'M' | 'L'>('M');

  // Load configured pipelines and matching executions
  const loadData = async (silent = false) => {
    try {
      if (!silent) setIsLoading(true);
      else setIsRefreshing(true);

      const [pipelinesRes, qubesRes, scansRes, findingsRes] = await Promise.allSettled([
        pipelineService.getPipelines(),
        qubeService.getQubes(),
        qubeService.getAllScans(),
        qubeService.getAllFindings(),
      ]);

      let loadedPipelines: QubePipelineModel[] = [];
      if (pipelinesRes.status === 'fulfilled' && pipelinesRes.value) {
        const rawContent = (pipelinesRes.value as any).content || pipelinesRes.value;
        if (Array.isArray(rawContent)) {
          loadedPipelines = rawContent;
        }
      }

      const loadedQubes = qubesRes.status === 'fulfilled' ? qubesRes.value || [] : [];
      const loadedScans = scansRes.status === 'fulfilled' ? scansRes.value || [] : [];
      const loadedFindings = findingsRes.status === 'fulfilled' ? findingsRes.value || [] : [];

      // If getPipelines returned empty, but there are user qubes, check each qube for pipelines
      if (loadedPipelines.length === 0 && loadedQubes.length > 0) {
        const perQubePipelines = await Promise.allSettled(
          loadedQubes.map((q: any) => pipelineService.getPipelinesByQube(q.id))
        );
        for (const res of perQubePipelines) {
          if (res.status === 'fulfilled' && res.value) {
            const list = (res.value as any).content || res.value;
            if (Array.isArray(list)) {
              loadedPipelines.push(...list);
            }
          }
        }
      }

      setPipelines(loadedPipelines);
      setQubes(loadedQubes);
      setScans(loadedScans);
      setFindings(loadedFindings);
    } catch (err) {
      console.warn('Failed to load pipelines catalog data:', err);
      toast.error('Failed to sync pipelines status');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Compute configured pipeline display items
  const configuredPipelines: ConfiguredPipelineDisplay[] = useMemo(() => {
    const getTimeAgo = (dateStr?: string) => {
      if (!dateStr) return 'Just now';
      const diff = Date.now() - new Date(dateStr).getTime();
      const mins = Math.floor(diff / 60000);
      const hrs = Math.floor(mins / 60);
      const days = Math.floor(hrs / 24);
      if (days > 0) return `${days}d ago`;
      if (hrs > 0) return `${hrs}h ago`;
      if (mins > 0) return `${mins}m ago`;
      return 'Just now';
    };

    const formatDuration = (startedAt?: string, completedAt?: string) => {
      if (!startedAt || !completedAt) return '1m 18s';
      const diffMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();
      const secs = Math.max(1, Math.round(diffMs / 1000));
      return secs > 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
    };

    const items: ConfiguredPipelineDisplay[] = [];

    // 1. First map explicitly created pipelines
    for (const p of pipelines) {
      const matchingQube = qubes.find((q) => q.id === p.qubeId);
      const matchingScans = scans.filter((s) => s.qubeId === p.qubeId);
      const totalRuns = matchingScans.length;

      let latestRun: any = null;
      if (matchingScans.length > 0) {
        const latestScan = matchingScans[0];
        const st = (latestScan.status || '').toUpperCase();
        const status: StageStatus = st === 'COMPLETED'
          ? 'SUCCESS'
          : st === 'FAILED'
          ? 'FAILED'
          : st === 'RUNNING'
          ? 'RUNNING'
          : 'QUEUED';

        latestRun = {
          id: latestScan.jobId || latestScan.id,
          runNumber: totalRuns,
          status,
          commit: latestScan.commitSha ? latestScan.commitSha.substring(0, 7) : 'HEAD',
          duration: formatDuration(latestScan.startedAt, latestScan.completedAt),
          timeAgo: getTimeAgo(latestScan.startedAt || latestScan.createdAt),
          evidenceGatePassed: status === 'SUCCESS',
        };
      }

      items.push({
        id: p.id,
        qubeId: p.qubeId,
        name: p.name,
        repositoryFullName: p.repositoryFullName || matchingQube?.name || 'repository',
        branch: p.branch || 'main',
        buildTool: p.buildTool || 'NPM',
        stagesCount: p.stages?.filter((s) => s.isEnabled).length || 9,
        isActive: p.isActive,
        totalRuns,
        latestRun,
      });
    }

    // 2. If user has Qubes that do not have an explicit pipeline yet, also include them so they can be viewed & configured
    for (const q of qubes) {
      const alreadyHasPipeline = items.some((item) => item.qubeId === q.id);
      if (!alreadyHasPipeline) {
        const matchingScans = scans.filter((s) => s.qubeId === q.id);
        const totalRuns = matchingScans.length;

        let latestRun: any = null;
        if (matchingScans.length > 0) {
          const latestScan = matchingScans[0];
          const st = (latestScan.status || '').toUpperCase();
          const status: StageStatus = st === 'COMPLETED'
            ? 'SUCCESS'
            : st === 'FAILED'
            ? 'FAILED'
            : st === 'RUNNING'
            ? 'RUNNING'
            : 'QUEUED';

          latestRun = {
            id: latestScan.jobId || latestScan.id,
            runNumber: totalRuns,
            status,
            commit: latestScan.commitSha ? latestScan.commitSha.substring(0, 7) : 'HEAD',
            duration: formatDuration(latestScan.startedAt, latestScan.completedAt),
            timeAgo: getTimeAgo(latestScan.startedAt || latestScan.createdAt),
            evidenceGatePassed: status === 'SUCCESS',
          };
        }

        const repoName = q.repoName || q.name || 'repository';
        items.push({
          id: q.id,
          qubeId: q.id,
          name: `${repoName.split('/').pop()}-pipeline`,
          repositoryFullName: repoName,
          branch: q.defaultBranch || q.targetBranch || 'main',
          buildTool: (q.language || 'NPM').toUpperCase(),
          stagesCount: 9,
          isActive: true,
          totalRuns,
          latestRun,
        });
      }
    }

    return items;
  }, [pipelines, qubes, scans]);

  // Navigate to runs for a pipeline
  const handleOpenPipelineRuns = (pipelineId: string) => {
    navigate(`/pipelines/${pipelineId}/runs`);
  };

  // Trigger execution
  const handleTriggerPipeline = async (pipelineId: string, pipelineName: string) => {
    try {
      toast.loading(`Triggering run for ${pipelineName}...`, { id: 'trigger-exec' });
      await pipelineService.triggerExecution(pipelineId, {
        branch: 'main',
        commitSha: 'HEAD',
        triggerType: 'MANUAL',
      });
      toast.success(`Pipeline run queued for ${pipelineName}!`, { id: 'trigger-exec' });
      await loadData(true);
    } catch (err: any) {
      console.warn('Trigger pipeline error:', err);
      // If endpoint failed because ID is a qube ID rather than pipeline ID, try scan trigger
      try {
        await qubeService.triggerScan(pipelineId, { scanType: 'ALL' });
        toast.success(`Security pipeline queued for ${pipelineName}!`, { id: 'trigger-exec' });
        await loadData(true);
      } catch (err2) {
        toast.error('Failed to trigger execution', { id: 'trigger-exec' });
      }
    }
  };

  return (
    <div className="space-y-6 pb-12 selection:bg-[#FF3B3B] selection:text-white font-sans bg-[#020408]">
      <PipelineCatalogTable
        pipelines={configuredPipelines}
        catalogFilter={catalogFilter}
        setCatalogFilter={setCatalogFilter}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        rowDensity={rowDensity}
        setRowDensity={setRowDensity}
        handleOpenPipelineRuns={handleOpenPipelineRuns}
        handleTriggerPipeline={handleTriggerPipeline}
        isRefreshing={isRefreshing}
        onRefresh={() => loadData(true)}
        navigate={navigate}
      />
    </div>
  );
}

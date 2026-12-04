import { useState, useEffect, useMemo } from 'react';
import { api } from '@/core/api/api-client';
import { qubeService } from '@/features/qubes/services/qube.service';
import { remediationService, RemediationCandidate } from '@/features/remediation/services/remediation.service';
import { toast } from 'sonner';
import type { ServiceHealthStatus, StreamErrors, DashboardMetrics } from '../types/dashboard.types';

export function useDashboard() {
  const [qubes, setQubes] = useState<any[]>([]);
  const [scans, setScans] = useState<any[]>([]);
  const [findings, setFindings] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<RemediationCandidate[]>([]);
  const [pullRequests, setPullRequests] = useState<RemediationCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [streamErrors, setStreamErrors] = useState<StreamErrors>({});
  const [serverHealth, setServerHealth] = useState<'UP' | 'DOWN' | 'DEGRADED'>('UP');

  const loadData = async () => {
    try {
      const [allQubes, allScans, allFindings, allCandidates, allPRs, healthCheck] = await Promise.allSettled([
        qubeService.getQubes(),
        qubeService.getAllScans(),
        qubeService.getAllFindings(),
        remediationService.getRemediationHistory(),
        remediationService.getPullRequests(),
        api.get('/health'),
      ]);

      const errors: StreamErrors = {};

      if (allQubes.status === 'fulfilled') {
        setQubes(allQubes.value || []);
      } else {
        errors.qubes = 'Failed to load repositories telemetry';
      }

      if (allScans.status === 'fulfilled') {
        setScans(allScans.value || []);
      } else {
        errors.scans = 'Failed to load pipeline scan runs';
      }

      if (allFindings.status === 'fulfilled') {
        setFindings(allFindings.value || []);
      } else {
        errors.findings = 'Failed to load security findings';
      }

      if (allCandidates.status === 'fulfilled') {
        setCandidates(allCandidates.value || []);
      } else {
        errors.candidates = 'Failed to load remediation candidates';
      }

      if (allPRs.status === 'fulfilled') {
        setPullRequests(allPRs.value || []);
      } else {
        errors.prs = 'Failed to load pull requests';
      }

      if (healthCheck.status === 'fulfilled') {
        setServerHealth('UP');
      } else {
        setServerHealth('DEGRADED');
      }

      setStreamErrors(errors);
      if (isRefreshing) {
        if (Object.keys(errors).length > 0) {
          toast.warning('Some telemetry streams are degraded', {
            id: 'dashboard-sync',
            description: 'Showing available cached data. Check service connection.',
          });
        } else {
          toast.success('Live telemetry synchronized successfully', {
            id: 'dashboard-sync',
          });
        }
      }
    } catch (err) {
      console.warn('Failed to load dashboard data:', err);
      if (isRefreshing) {
        toast.error('Failed to refresh live telemetry', { id: 'dashboard-sync' });
      }
      setServerHealth('DOWN');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadData();
  };

  const isServerUp = serverHealth === 'UP';
  const platformServices: ServiceHealthStatus[] = useMemo(() => [
    {
      name: 'JQube Server',
      role: 'Spring Boot REST & Orchestrator',
      port: '8081',
      status: serverHealth,
      latencyMs: isServerUp ? 12 : 0,
    },
    {
      name: 'JQube Scanner',
      role: 'DooD Security Multi-Engine',
      port: '8082',
      status: streamErrors.scans ? 'DOWN' : 'UP',
      latencyMs: streamErrors.scans ? 0 : 18,
    },
    {
      name: 'R-Agent',
      role: 'FastAPI Multi-Agent AI',
      port: '8000',
      status: streamErrors.candidates ? 'DEGRADED' : 'UP',
      latencyMs: streamErrors.candidates ? 0 : 25,
    },
    {
      name: 'PostgreSQL 16',
      role: 'Primary Persistence Layer',
      port: '5432',
      status: isServerUp ? 'UP' : 'DOWN',
      latencyMs: isServerUp ? 2 : 0,
    },
    {
      name: 'RabbitMQ 4',
      role: 'Asynchronous Event Broker',
      port: '5672',
      status: isServerUp ? 'UP' : 'DOWN',
      latencyMs: isServerUp ? 4 : 0,
    },
    {
      name: 'Redis 7',
      role: 'Distributed State & Cache',
      port: '6379',
      status: isServerUp ? 'UP' : 'DOWN',
      latencyMs: isServerUp ? 1 : 0,
    },
    {
      name: 'Gemini / Ollama',
      role: 'AI Model Inference Providers',
      port: 'Cloud',
      status: 'UP',
      latencyMs: 110,
    },
    {
      name: 'GitHub OAuth',
      role: 'SCM & Delivery API',
      port: 'API',
      status: streamErrors.prs ? 'DEGRADED' : 'UP',
      latencyMs: streamErrors.prs ? 0 : 85,
    },
  ], [serverHealth, isServerUp, streamErrors]);

  const metrics: DashboardMetrics = useMemo(() => {
    const totalFindings = findings.length;
    const critical = findings.filter((f) => (f.severity || '').toUpperCase() === 'CRITICAL').length;
    const high = findings.filter((f) => (f.severity || '').toUpperCase() === 'HIGH').length;
    const resolved = findings.filter((f) => (f.status || '').toUpperCase() === 'RESOLVED').length;
    const openBacklog = totalFindings - resolved;

    const activeScans = scans.filter((s) => s.status === 'RUNNING' || s.status === 'QUEUED').length;
    const verifiedCandidates = candidates.filter((c) => c.verificationStatus === 'PASSED').length;
    const failedVerifications = candidates.filter((c) => c.verificationStatus === 'FAILED').length;
    const approvedCandidates = candidates.filter((c) => c.approved).length;

    return {
      totalFindings,
      critical,
      high,
      openBacklog,
      resolved,
      activeScans,
      verifiedCandidates,
      failedVerifications,
      approvedCandidates,
      totalPRs: pullRequests.length,
    };
  }, [findings, scans, candidates, pullRequests]);

  const pendingApprovals = useMemo(() => {
    return candidates.filter(
      (c) => c.verificationStatus === 'PASSED' && !c.approved && c.status !== 'PR_CREATED'
    );
  }, [candidates]);

  const failedVerificationItems = useMemo(() => {
    return candidates.filter((c) => c.verificationStatus === 'FAILED');
  }, [candidates]);

  return {
    qubes,
    scans,
    findings,
    candidates,
    pullRequests,
    isLoading,
    isRefreshing,
    streamErrors,
    serverHealth,
    platformServices,
    metrics,
    pendingApprovals,
    failedVerificationItems,
    handleRefresh,
  };
}

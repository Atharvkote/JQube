// JQube — Dashboard & Telemetry Feature Query Hooks (TS)
// Standardized server-state management for platform metrics, security posture, and analytics charts.

import { useQuery } from '@tanstack/react-query';
import {
  fetchDashboardSummary,
  fetchSeverityData,
  fetchRepositoryMetrics,
  fetchWeeklyScans,
  fetchRecentScans,
} from '../services/dashboard.service';
import { queryKeys } from '@/shared/constants/query-keys';
import type { TimeRange } from '@/types';

/**
 * Fetch high-level platform telemetry summary metrics.
 */
export function useDashboardSummaryQuery(timeRange: TimeRange, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.dashboard.telemetry(), 'summary', timeRange] as const,
    queryFn: () => fetchDashboardSummary(timeRange),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 1, // 1 minute
  });
}

/**
 * Fetch vulnerability counts grouped by severity level.
 */
export function useSeverityChartQuery(timeRange: TimeRange, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.dashboard.telemetry(), 'severity', timeRange] as const,
    queryFn: () => fetchSeverityData(timeRange),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 1,
  });
}

/**
 * Fetch vulnerability distribution across connected repositories.
 */
export function useRepositoryMetricsQuery(timeRange: TimeRange, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.dashboard.telemetry(), 'repos', timeRange] as const,
    queryFn: () => fetchRepositoryMetrics(timeRange),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 1,
  });
}

/**
 * Fetch weekly scan trend data (passed vs failed).
 */
export function useWeeklyScansQuery(timeRange: TimeRange, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.dashboard.telemetry(), 'weekly', timeRange] as const,
    queryFn: () => fetchWeeklyScans(timeRange),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 1,
  });
}

/**
 * Fetch recent scan executions table.
 */
export function useRecentScansQuery(timeRange: TimeRange, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.dashboard.telemetry(), 'recent', timeRange] as const,
    queryFn: () => fetchRecentScans(timeRange),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 1,
  });
}

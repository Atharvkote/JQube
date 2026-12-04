import type { WebhookLog, GitProvider } from '@/types';

export type ChartTimeRange = '1H' | '6H' | '24H' | '7D';

export interface FilterState {
  search: string;
  provider: 'all' | GitProvider;
  eventType: string;
  status: string;
  timeRange: 'all' | '15m' | '1h' | 'today';
}

export interface EnrichedLog extends WebhookLog {
  durationMs: number;
  author: string;
  ipAddress: string;
  signatureVerified: boolean;
  sizeBytes: number;
  errorReason?: string;
}

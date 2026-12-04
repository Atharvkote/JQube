import { isFindingForQube } from '@/features/qubes/services/qube.service';

export const getTimeAgo = (dateStr?: string) => {
  if (!dateStr) return 'just now';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
};

export const getQubeFindingsMetrics = (findings: any[], qube: any) => {
  const qubeFindings = findings.filter((f) => isFindingForQube(f, qube));
  const criticalCount = qubeFindings.filter(
    (f) => (f.severity || '').toUpperCase() === 'CRITICAL'
  ).length;
  return {
    qubeFindings,
    count: qubeFindings.length,
    criticalCount,
  };
};

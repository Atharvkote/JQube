import { useContext } from 'react';
import { ScanContext, type ScanContextValue } from '@/features/scans/context/scan-context';

const defaultScanContext: ScanContextValue = {
  vulnerabilities: [],
  scanHistory: [],
  remediationHistory: [],
  loading: false,
  addRemediationEntry: () => { },
  refreshVulnerabilities: async () => { },
  refreshScans: async () => { },
};

// hook to consume scan context
export function useScan(): ScanContextValue {
  const context = useContext(ScanContext);
  return context || defaultScanContext;
}
export default useScan;

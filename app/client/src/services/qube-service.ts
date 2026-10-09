// JQube — Qube Service Layer
// Handles all Qube (imported GitHub repository) operations.

import type { GithubRepo, Qube, UpdateQubeDTO, Vulnerability, ScanHistoryItem, Repository, Severity } from '@/types';
import { api } from '@/api/axios';

export const mapQubeDtoToQube = (q: any): Qube => ({
  id: q.id,
  qubeName: q.name || q.repositoryName || 'Unknown',
  repoName: q.repositoryName || 'Unknown',
  repoOwner: q.repositoryOwner || 'Unknown',
  fullName: q.repositoryFullName || 'Unknown',
  description: q.description || '',
  githubUrl: q.htmlUrl || '',
  visibility: q.privateRepository ? 'private' : 'public',
  language: q.language || null, 
  defaultBranch: q.targetBranch || q.defaultBranch || 'main',
  status: q.archived ? 'Inactive' : 'Active',
  createdAt: q.createdAt || new Date().toISOString(),
  updatedAt: q.updatedAt || new Date().toISOString()
});

export const mapScanFindingToVulnerability = (f: any): Vulnerability => {
  const rawSev = (f.severity || 'LOW').toUpperCase();
  const severityMap: Record<string, Severity> = {
    CRITICAL: 'Critical',
    HIGH: 'High',
    MEDIUM: 'Medium',
    LOW: 'Low'
  };
  const severity: Severity = severityMap[rawSev] || 'Low';

  // Approximate CVSS based on severity if not provided
  let cvss = 3.5;
  if (severity === 'Critical') cvss = 9.8;
  else if (severity === 'High') cvss = 7.8;
  else if (severity === 'Medium') cvss = 5.4;

  const isOpen = !f.status || f.status === 'OPEN';

  return {
    id: f.id,
    severity,
    repository: f.qubeName || 'Unknown Qube',
    fileName: f.filePath || 'Unknown file',
    lineNumber: f.lineStart || 1,
    cve: f.cve || 'N/A',
    cwe: f.ruleId || 'CWE-UNKNOWN',
    cvss,
    status: isOpen ? 'Open' : 'Remediated',
    description: f.description || f.title || `Security finding detected by ${f.toolName || 'scanner'}`,
    risk: f.title || `Risk identified: ${f.ruleId || 'Security rule violated'}`,
    recommendation: f.fixedVersion
      ? `Upgrade package ${f.packageName || ''} to version ${f.fixedVersion} or higher.`
      : `Inspect ${f.filePath || 'file'} around line ${f.lineStart || 1} and sanitize untrusted input or enforce memory/secret safety patterns.`,
    codeSnippet: f.metadataJson ? (() => {
      try {
        const meta = typeof f.metadataJson === 'string' ? JSON.parse(f.metadataJson) : f.metadataJson;
        return meta?.code || meta?.snippet || `// Finding detected at line ${f.lineStart || 1}`;
      } catch {
        return `// Finding detected at line ${f.lineStart || 1}`;
      }
    })() : `// Finding detected at line ${f.lineStart || 1}`,
    secureCodeSuggestion: f.fixedVersion
      ? `Update dependencies in your build configuration to require ${f.fixedVersion}.`
      : undefined
  };
};

export const mapScanSummaryToScanHistoryItem = (s: any): ScanHistoryItem => {
  const st = (s.status || '').toUpperCase();
  const status: 'Completed' | 'Scanning' | 'Failed' =
    st === 'COMPLETED' ? 'Completed' : (st === 'RUNNING' || st === 'QUEUED' ? 'Scanning' : 'Failed');

  let duration = 'Calculating...';
  if (s.startedAt && s.completedAt) {
    const diffMs = new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime();
    const secs = Math.max(1, Math.round(diffMs / 1000));
    duration = secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
  } else if (status === 'Completed') {
    duration = '12s';
  } else if (status === 'Failed') {
    duration = 'Failed';
  }

  const dateStr = s.createdAt ? new Date(s.createdAt).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }) : 'Just now';

  const trig = s.triggerType === 'WEBHOOK' ? 'Webhook Push' : 'Manual Scan';
  const scanTypeStr = s.scanType ? ` [${s.scanType}]` : '';

  return {
    id: s.jobId || s.id,
    repository: s.qubeName || 'Unknown Qube',
    trigger: `${trig}${scanTypeStr}`,
    time: dateStr,
    duration,
    totalIssues: s.totalFindings ?? ((s.criticalCount || 0) + (s.highCount || 0) + (s.mediumCount || 0) + (s.lowCount || 0)),
    status
  };
};

export const qubeService = {
  /**
   * Fetch all GitHub repositories available for the authenticated user.
   */
  async getGithubRepositories(): Promise<{ repos: GithubRepo[], stats: { public: number, private: number } }> {
    const response = await api.get('/github/repos');
    const rawRepos = response.data.data || [];
    
    const mappedRepos: GithubRepo[] = rawRepos.map((r: any) => ({
      ...r,
      owner: r.owner?.login || '',
      private: r.private,
      visibility: r.private ? 'private' : 'public'
    }));

    const stats = {
      public: mappedRepos.filter(r => !r.private).length,
      private: mappedRepos.filter(r => r.private).length
    };

    const qubesResponse = await api.get('/qube');
    const existingQubes = qubesResponse.data.data || [];
    const importedFullNames = new Set(existingQubes.map((q: any) => q.repositoryFullName));

    return {
      repos: mappedRepos.filter((r) => !importedFullNames.has(r.full_name)),
      stats
    };
  },

  /**
   * Fetch all GitHub repositories for the Repositories page, with linked Qube metadata attached.
   */
  async getAllRepositoriesWithQubes(): Promise<{ repos: GithubRepo[], qubes: Qube[] }> {
    const [ghResponse, qubes] = await Promise.all([
      api.get('/github/repos').catch(() => ({ data: { data: [] } })),
      qubeService.getAllQubes().catch(() => [])
    ]);

    const rawRepos = ghResponse.data?.data || [];
    const qubesMap = new Map<string, Qube>();
    for (const q of qubes) {
      if (q.fullName) qubesMap.set(q.fullName.toLowerCase(), q);
      if (q.repoName) qubesMap.set(q.repoName.toLowerCase(), q);
    }

    const mappedRepos: GithubRepo[] = rawRepos.map((r: any) => {
      const q = qubesMap.get((r.full_name || '').toLowerCase()) || qubesMap.get((r.name || '').toLowerCase());
      return {
        ...r,
        owner: r.owner?.login || r.owner || '',
        private: Boolean(r.private),
        visibility: r.private ? 'private' : 'public',
        topics: Array.isArray(r.topics) && r.topics.length > 0 ? r.topics : undefined,
        license: r.license,
        stargazers_count: r.stargazers_count ?? r.stargazersCount ?? 0,
        forks_count: r.forks_count ?? r.forksCount ?? 0,
        qube: q
      };
    });

    return { repos: mappedRepos, qubes };
  },

  /**
   * Import a GitHub repository as a new Qube.
   */
  async importRepository(repo: GithubRepo, customName?: string): Promise<Qube> {
    const payload = {
      repositoryIdentifier: repo.full_name,
      name: customName?.trim() || repo.name,
      targetBranch: repo.default_branch,
      webhookEnabled: true,
      autoScanEnabled: true,
      aiRemediationEnabled: true
    };
    const response = await api.post('/qube/import', payload);
    return mapQubeDtoToQube(response.data.data);
  },

  /**
   * Get all Qubes registered in the workspace.
   */
  async getAllQubes(): Promise<Qube[]> {
    const response = await api.get('/qube');
    const rawQubes = response.data.data || [];
    return rawQubes.map(mapQubeDtoToQube);
  },

  /**
   * Update editable fields of a Qube.
   */
  async updateQube(id: string, data: UpdateQubeDTO): Promise<Qube> {
    const response = await api.put(`/qube/${id}`, data);
    return mapQubeDtoToQube(response.data.data);
  },

  /**
   * Remove (unlink) a Qube from the workspace.
   */
  async removeQube(id: string): Promise<void> {
    await api.delete(`/qube/${id}`);
  },

  /**
   * Start a new scan for a Qube.
   */
  async startScan(id: string, commitSha?: string, scanType: string = 'ALL'): Promise<any> {
    const response = await api.post(`/qubes/${id}/scans`, {
      commitSha: commitSha && commitSha !== '0000000' ? commitSha : 'HEAD',
      scanType: scanType
    });
    return response.data;
  },

  /**
   * Get all scans across all user Qubes.
   */
  async getAllScans(): Promise<any[]> {
    const response = await api.get('/qubes/scans');
    return response.data?.data || [];
  },

  /**
   * Get all scans for a specific Qube.
   */
  async getQubeScans(qubeId: string): Promise<any[]> {
    const response = await api.get(`/qubes/${qubeId}/scans`);
    return response.data?.data || [];
  },

  /**
   * Get latest scan for a Qube with tools and findings.
   */
  async getLatestScan(qubeId: string): Promise<any> {
    const response = await api.get(`/qubes/${qubeId}/scans/latest`);
    return response.data?.data;
  },

  /**
   * Get scan detail by job ID.
   */
  async getScanDetail(jobId: string): Promise<any> {
    const response = await api.get(`/qubes/scans/${jobId}/detail`);
    return response.data?.data;
  },

  /**
   * Get all security findings across all user Qubes.
   */
  async getAllFindings(): Promise<any[]> {
    const response = await api.get('/qubes/findings');
    return response.data?.data || [];
  },

  /**
   * Get security findings for a specific Qube.
   */
  async getQubeFindings(qubeId: string): Promise<any[]> {
    const response = await api.get(`/qubes/${qubeId}/findings`);
    return response.data?.data || [];
  },

  /**
   * Get finding details by finding ID.
   */
  async getFindingById(findingId: string): Promise<any> {
    const response = await api.get(`/qubes/findings/${findingId}`);
    return response.data?.data;
  },

  /**
   * Get security findings for a scan job.
   */
  async getScanFindings(jobId: string): Promise<any[]> {
    const response = await api.get(`/qubes/scans/${jobId}/findings`);
    return response.data?.data || [];
  },

  /**
   * Get tool runs for a scan job.
   */
  async getScanToolRuns(jobId: string): Promise<any[]> {
    const response = await api.get(`/qubes/scans/${jobId}/tools`);
    return response.data?.data || [];
  },

  /**
   * Get historical logs for a scan job.
   */
  async getScanLogs(jobId: string): Promise<any[]> {
    const response = await api.get(`/qubes/scans/${jobId}/logs`);
    return response.data?.data || [];
  },

  /**
   * Get all historical logs for a Qube.
   */
  async getQubeLogs(qubeId: string): Promise<any[]> {
    const response = await api.get(`/qubes/${qubeId}/logs`);
    return response.data?.data || [];
  },
};

// JQube — Qube Service Layer
// Handles all Qube (imported GitHub repository) operations.

import type { GithubRepo, Qube, UpdateQubeDTO, Vulnerability, ScanHistoryItem, Repository, Severity } from '@/types';
import { api } from '@/core/api/api-client';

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
      : undefined,
    scanJobId: f.scanJobId || f.scanJob?.id,
    qubeId: f.qubeId,
    toolName: f.toolName || f.scanner,
    ruleId: f.ruleId,
    lineEnd: f.lineEnd || f.lineStart || 1,
    rawFinding: f,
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
    qubeId: s.qubeId,
    commitSha: s.commitSha,
    branch: s.targetBranch || s.branch || s.defaultBranch,
    repository: s.qubeName || 'Unknown Qube',
    trigger: `${trig}${scanTypeStr}`,
    time: dateStr,
    duration,
    totalIssues: s.totalFindings ?? ((s.criticalCount || 0) + (s.highCount || 0) + (s.mediumCount || 0) + (s.lowCount || 0)),
    status
  };
};

/**
 * Safely checks if a security finding belongs to a specific Qube repository.
 * Compares strictly by ID or non-empty trimmed repository names, avoiding any
 * falsy or undefined-equality pitfalls.
 */
export const isFindingForQube = (finding: any, qube: any): boolean => {
  if (!finding || !qube) return false;

  // 1. Primary check: UUID match
  const qId = qube.id ? String(qube.id).trim().toLowerCase() : '';
  const fQubeId = finding.qubeId ? String(finding.qubeId).trim().toLowerCase() : '';
  if (qId && fQubeId && qId === fQubeId) {
    return true;
  }

  // 2. Secondary check: Name match (strict non-empty string comparison)
  const qubeNames = [
    qube.qubeName,
    qube.repoName,
    qube.name,
    qube.fullName,
    qube.repositoryFullName,
    qube.repositoryName
  ]
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .map((n) => n.trim().toLowerCase());

  const findingNames = [
    finding.qubeName,
    finding.repository,
    finding.repoName,
    finding.repositoryName
  ]
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .map((n) => n.trim().toLowerCase());

  if (qubeNames.length === 0 || findingNames.length === 0) {
    return false;
  }

  for (const q of qubeNames) {
    for (const fn of findingNames) {
      if (q === fn) return true;
      if (q.endsWith('/' + fn) || fn.endsWith('/' + q)) return true;
    }
  }

  return false;
};

/**
 * Safely checks if a scan job belongs to a specific Qube repository.
 */
export const isScanForQube = (scan: any, qube: any): boolean => {
  if (!scan || !qube) return false;

  // 1. Primary check: UUID match
  const qId = qube.id ? String(qube.id).trim().toLowerCase() : '';
  const sQubeId = scan.qubeId ? String(scan.qubeId).trim().toLowerCase() : '';
  if (qId && sQubeId && qId === sQubeId) {
    return true;
  }

  // 2. Secondary check: Name match
  const qubeNames = [
    qube.qubeName,
    qube.repoName,
    qube.name,
    qube.fullName,
    qube.repositoryFullName
  ]
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .map((n) => n.trim().toLowerCase());

  const scanNames = [
    scan.qubeName,
    scan.repository,
    scan.repoName,
    scan.repositoryName
  ]
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .map((n) => n.trim().toLowerCase());

  if (qubeNames.length === 0 || scanNames.length === 0) {
    return false;
  }

  for (const q of qubeNames) {
    for (const sn of scanNames) {
      if (q === sn) return true;
      if (q.endsWith('/' + sn) || sn.endsWith('/' + q)) return true;
    }
  }

  return false;
};

export const qubeService = {
  /**
   * Fetch all GitHub repositories available for the authenticated user.
   */
  async getGithubRepositories(): Promise<{ repos: GithubRepo[], stats: { public: number, private: number } }> {
    try {
      const response = await api.get('/github/repos');
      const rawRepos = response.data?.data || [];
      
      const mappedRepos: GithubRepo[] = rawRepos.map((r: any) => ({
        ...r,
        full_name: r.full_name || r.fullName || `${r.owner?.login || ''}/${r.name}`,
        owner: r.owner?.login || r.owner || '',
        private: Boolean(r.private ?? r.privateRepository),
        visibility: (r.private ?? r.privateRepository) ? 'private' : 'public',
        default_branch: r.default_branch || r.defaultBranch || 'main',
        updated_at: r.updated_at || r.updatedAt || new Date().toISOString(),
      }));

      const stats = {
        public: mappedRepos.filter(r => !r.private).length,
        private: mappedRepos.filter(r => r.private).length
      };

      const qubesResponse = await api.get('/qube');
      const existingQubes = qubesResponse.data?.data || [];
      const importedFullNames = new Set(
        existingQubes.map((q: any) => (q.repositoryFullName || q.fullName || q.qubeName || q.name || '').toLowerCase())
      );

      return {
        repos: mappedRepos.filter((r) => {
          const fn = (r.full_name || '').toLowerCase();
          const n = (r.name || '').toLowerCase();
          return !importedFullNames.has(fn) && !importedFullNames.has(n);
        }),
        stats
      };
    } catch (e: any) {
      console.error('Failed to fetch github repos from backend:', e);
      throw e;
    }
  },

  /**
   * Fetch all GitHub repositories for the Repositories page, with linked Qube metadata attached.
   */
  async getAllRepositoriesWithQubes(): Promise<{ repos: GithubRepo[], qubes: Qube[] }> {
    const [ghResponse, qubes] = await Promise.all([
      api.get('/github/repos'),
      qubeService.getAllQubes(),
    ]);

    const rawRepos = ghResponse.data?.data || [];
    const qubesMap = new Map<string, Qube>();
    for (const q of qubes) {
      if (q.fullName) qubesMap.set(q.fullName.toLowerCase(), q);
      if (q.repoName) qubesMap.set(q.repoName.toLowerCase(), q);
      if (q.qubeName) qubesMap.set(q.qubeName.toLowerCase(), q);
      if ((q as any).name) qubesMap.set((q as any).name.toLowerCase(), q);
    }

    const mappedRepos: GithubRepo[] = rawRepos.map((r: any) => {
      const fn = (r.full_name || r.fullName || `${r.owner?.login || ''}/${r.name}`).toLowerCase();
      const n = (r.name || '').toLowerCase();
      const q = qubesMap.get(fn) || qubesMap.get(n);
      return {
        ...r,
        full_name: r.full_name || r.fullName || `${r.owner?.login || ''}/${r.name}`,
        owner: r.owner?.login || r.owner || '',
        private: Boolean(r.private ?? r.privateRepository),
        visibility: (r.private ?? r.privateRepository) ? 'private' : 'public',
        default_branch: r.default_branch || r.defaultBranch || 'main',
        updated_at: r.updated_at || r.updatedAt || new Date().toISOString(),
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

  async getQubes(): Promise<Qube[]> {
    return this.getAllQubes();
  },

  async getQubeById(id: string): Promise<Qube | null> {
    try {
      const response = await api.get(`/qube/${id}`);
      return response.data?.data ? mapQubeDtoToQube(response.data.data) : null;
    } catch {
      const all = await this.getAllQubes();
      return all.find((q) => q.id === id) || null;
    }
  },

  async createQube(payload: any): Promise<Qube> {
    const response = await api.post('/qube/import', payload);
    return mapQubeDtoToQube(response.data.data);
  },

  async triggerScan(id: string, options?: {
    branch?: string;
    commitSha?: string;
    scanType?: string;
    installCommand?: string;
    buildCommand?: string;
    runCommand?: string;
    testCommand?: string;
  }): Promise<any> {
    const data = await this.startScan(
      id,
      options?.commitSha,
      options?.scanType || 'ALL',
      options?.installCommand,
      options?.buildCommand,
      options?.runCommand,
      options?.testCommand
    );
    return data?.data || data;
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
  async startScan(
    id: string,
    commitSha?: string,
    scanType: string = 'ALL',
    installCommand?: string,
    buildCommand?: string,
    runCommand?: string,
    testCommand?: string
  ): Promise<any> {
    const response = await api.post(`/qubes/${id}/scans`, {
      commitSha: commitSha && commitSha !== '0000000' ? commitSha : 'HEAD',
      scanType: scanType,
      installCommand: installCommand?.trim() || undefined,
      buildCommand: buildCommand?.trim() || undefined,
      runCommand: runCommand?.trim() || undefined,
      testCommand: testCommand?.trim() || undefined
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
    try {
      const response = await api.get('/scans/findings');
      return response.data?.data || [];
    } catch {
      const response = await api.get('/qubes/findings');
      return response.data?.data || [];
    }
  },

  /**
   * Get security findings for a specific Qube.
   */
  async getQubeFindings(qubeId: string, scanner?: string): Promise<any[]> {
    const query = scanner ? `?scanner=${encodeURIComponent(scanner)}` : '';
    try {
      const response = await api.get(`/scans/${qubeId}/findings${query}`);
      return response.data?.data || [];
    } catch {
      const response = await api.get(`/qubes/${qubeId}/findings${query}`);
      return response.data?.data || [];
    }
  },

  /**
   * Get finding details by finding ID.
   */
  async getFindingById(findingId: string): Promise<any> {
    try {
      const response = await api.get(`/scans/findings/${findingId}`);
      return response.data?.data;
    } catch {
      const response = await api.get(`/qubes/findings/${findingId}`);
      return response.data?.data;
    }
  },

  /**
   * Get security findings for a scan job.
   */
  async getScanFindings(jobId: string, scanner?: string): Promise<any[]> {
    const query = scanner ? `?scanner=${encodeURIComponent(scanner)}` : '';
    try {
      const response = await api.get(`/scans/scans/${jobId}/findings${query}`);
      return response.data?.data || [];
    } catch {
      const response = await api.get(`/qubes/scans/${jobId}/findings${query}`);
      return response.data?.data || [];
    }
  },

  /**
   * Get tool runs for a scan job.
   */
  async getScanToolRuns(jobId: string): Promise<any[]> {
    try {
      const response = await api.get(`/scans/scans/${jobId}/tools`);
      return response.data?.data || [];
    } catch {
      const response = await api.get(`/qubes/scans/${jobId}/tools`);
      return response.data?.data || [];
    }
  },

  /**
   * Get historical logs for a scan job.
   */
  async getScanLogs(jobId: string, scanner?: string): Promise<any[]> {
    const query = scanner ? `?scanner=${encodeURIComponent(scanner)}` : '';
    try {
      const response = await api.get(`/scans/scans/${jobId}/logs${query}`);
      return response.data?.data || [];
    } catch {
      const response = await api.get(`/qubes/scans/${jobId}/logs${query}`);
      return response.data?.data || [];
    }
  },

  /**
   * Get all historical logs for a Qube.
   */
  async getQubeLogs(qubeId: string, scanner?: string): Promise<any[]> {
    const query = scanner ? `?scanner=${encodeURIComponent(scanner)}` : '';
    const response = await api.get(`/qubes/${qubeId}/logs${query}`);
    return response.data?.data || [];
  },

  /**
   * Get complete repository codebase file tree for a Qube.
   */
  async getQubeTree(qubeId: string): Promise<Array<{ path: string; name: string; size: number }>> {
    try {
      const response = await api.get(`/qube/${qubeId}/tree`);
      return response.data?.data || [];
    } catch (e) {
      console.warn('Failed to fetch qube file tree:', e);
      return [];
    }
  },

  /**
   * Get raw file content from repository workspace.
   */
  async getQubeFileContent(qubeId: string, path: string): Promise<string> {
    try {
      const response = await api.get(`/qube/${qubeId}/file`, { params: { path } });
      return response.data?.data?.content || '';
    } catch (e) {
      console.warn('Failed to fetch qube file content:', e);
      return '';
    }
  },
};

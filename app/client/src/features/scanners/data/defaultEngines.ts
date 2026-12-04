import type { ScannerEngine } from '../types/scanner.types';

export const DEFAULT_ENGINES: ScannerEngine[] = [
  {
    id: 'semgrep',
    name: 'Semgrep SAST Engine',
    shortName: 'Semgrep',
    category: 'SAST',
    status: 'UP',
    version: '1.80.0',
    containerImage: 'semgrep/semgrep:1.80.0',
    dockerHubUrl: 'https://hub.docker.com/r/semgrep/semgrep',
    dockerHubTagUrl: 'https://hub.docker.com/layers/semgrep/semgrep/1.80.0/images',
    description:
      'High-speed, multi-language Abstract Syntax Tree (AST) pattern matching engine enforcing enterprise OWASP Top 10, CWE, and taint tracking security rules.',
    primaryFunction:
      'Static Application Security Testing (SAST) directly inside isolated source code trees with deep semantic analysis.',
    architecture: 'Docker-out-of-Docker (DooD) Ephemeral Container',
    socketPath: '/var/run/docker.sock',
    mounts: [
      { host: '/tmp/jqube/workspaces/sources/{scanId}', container: '/src', mode: 'ro' },
      { host: '/tmp/jqube/workspaces/reports/{scanId}', container: '/reports', mode: 'rw' },
    ],
    command:
      'docker run --rm --volumes-from jqube-scanner semgrep/semgrep:1.80.0 semgrep scan --config auto --json --output /reports/semgrep.json /src',
    commandLines: [
      {
        prompt: '$',
        tokens: [
          { text: 'docker ', color: 'text-sky-400', isBold: true },
          { text: 'run ', color: 'text-emerald-400', isBold: true },
          { text: '--rm \\', color: 'text-amber-300' },
        ],
      },
      {
        tokens: [
          { text: '    --volumes-from ', color: 'text-amber-300' },
          { text: 'jqube-scanner \\', color: 'text-purple-300' },
        ],
      },
      {
        tokens: [
          { text: '    semgrep/semgrep:1.80.0 \\', color: 'text-sky-300', isBold: true },
        ],
      },
      {
        tokens: [
          { text: '    semgrep ', color: 'text-sky-400', isBold: true },
          { text: 'scan \\', color: 'text-emerald-400', isBold: true },
        ],
      },
      {
        tokens: [
          { text: '    --config ', color: 'text-amber-300' },
          { text: 'auto \\', color: 'text-emerald-300' },
        ],
      },
      {
        tokens: [
          { text: '    --json \\', color: 'text-amber-300' },
        ],
      },
      {
        tokens: [
          { text: '    --output ', color: 'text-amber-300' },
          { text: '/reports/semgrep.json ', color: 'text-purple-300' },
          { text: '/src', color: 'text-zinc-200' },
        ],
      },
    ],
    cpuQuota: '2.0 Cores',
    memoryLimit: '4,096 MB',
    timeoutSeconds: 300,
    supportedTargets: [
      'Java (Spring Boot, Jakarta)',
      'JavaScript / TypeScript (Node, React, Next.js)',
      'Python (Django, Flask, FastAPI)',
      'Go (Golang)',
      'Rust',
      'C / C++',
      'Ruby on Rails',
      'PHP',
      'Dockerfile & Kubernetes YAML',
    ],
    securityCoverage: [
      'OWASP Top 10 Vulnerabilities',
      'CWE Top 25 Most Dangerous Software Weaknesses',
      'SQL Injection (SQLi) & Parameter Pollution',
      'Cross-Site Scripting (Reflected & Stored XSS)',
      'Path Traversal & Insecure Direct Object References',
      'Server-Side Request Forgery (SSRF)',
      'Insecure Deserialization & Memory Corruption',
      'Hardcoded Cryptographic Keys & Weak Ciphers',
    ],
    rulesCount: '2,850+ AST Semantic Rules',
    averageLatency: '8.4s',
    lastHealthCheck: 'Just now',
    pingMs: 14,
    environmentVars: {
      SEMGREP_RULES: 'auto (OWASP, CWE, JQube-Enterprise)',
      SEMGREP_TIMEOUT: '300',
      SEMGREP_METRICS: 'off',
      PYTHONUNBUFFERED: '1',
    },
    documentationUrl: 'https://semgrep.dev/docs/',
  },
  {
    id: 'gitleaks',
    name: 'Gitleaks Secret Detection',
    shortName: 'Gitleaks',
    category: 'SECRET',
    status: 'UP',
    version: '8.18.2',
    containerImage: 'zricethezav/gitleaks:v8.18.2',
    dockerHubUrl: 'https://hub.docker.com/r/zricethezav/gitleaks',
    dockerHubTagUrl: 'https://hub.docker.com/r/zricethezav/gitleaks/tags?name=v8.18.2',
    description:
      'High-throughput secret detector auditing complete commit histories and working trees for hardcoded credentials, API tokens, and cryptographic private keys.',
    primaryFunction:
      'Eliminate credential leaks by regex pattern scanning combined with Shannon Entropy gating to catch unencrypted secrets before production.',
    architecture: 'Docker-out-of-Docker (DooD) Ephemeral Container',
    socketPath: '/var/run/docker.sock',
    mounts: [
      { host: '/tmp/jqube/workspaces/sources/{scanId}', container: '/src', mode: 'ro' },
      { host: '/tmp/jqube/workspaces/reports/{scanId}', container: '/reports', mode: 'rw' },
    ],
    command:
      'docker run --rm --volumes-from jqube-scanner zricethezav/gitleaks:v8.18.2 detect --source=/src --no-banner --report-path=/reports/gitleaks.json --report-format=json',
    commandLines: [
      {
        prompt: '$',
        tokens: [
          { text: 'docker ', color: 'text-sky-400', isBold: true },
          { text: 'run ', color: 'text-emerald-400', isBold: true },
          { text: '--rm \\', color: 'text-amber-300' },
        ],
      },
      {
        tokens: [
          { text: '    --volumes-from ', color: 'text-amber-300' },
          { text: 'jqube-scanner \\', color: 'text-purple-300' },
        ],
      },
      {
        tokens: [
          { text: '    zricethezav/gitleaks:v8.18.2 \\', color: 'text-sky-300', isBold: true },
        ],
      },
      {
        tokens: [
          { text: '    detect \\', color: 'text-emerald-400', isBold: true },
        ],
      },
      {
        tokens: [
          { text: '    --source=', color: 'text-amber-300' },
          { text: '/src \\', color: 'text-zinc-200' },
        ],
      },
      {
        tokens: [
          { text: '    --no-banner \\', color: 'text-amber-300' },
        ],
      },
      {
        tokens: [
          { text: '    --report-path=', color: 'text-amber-300' },
          { text: '/reports/gitleaks.json \\', color: 'text-purple-300' },
        ],
      },
      {
        tokens: [
          { text: '    --report-format=', color: 'text-amber-300' },
          { text: 'json', color: 'text-emerald-300' },
        ],
      },
    ],
    cpuQuota: '1.0 Cores',
    memoryLimit: '2,048 MB',
    timeoutSeconds: 60,
    supportedTargets: [
      'Git Commit Graph & History',
      '.env, .env.local, .env.production',
      'Configuration Files (YAML, JSON, TOML, XML)',
      'CI/CD Pipelines (GitHub Actions, GitLab CI)',
      'Hardcoded strings in Source Code',
      'Private RSA / OpenSSH Certificate Keys',
    ],
    securityCoverage: [
      'Cloud API Tokens (AWS Access Keys, GCP Service Accounts, Azure Secrets)',
      'Version Control Tokens (GitHub PAT, GitLab Tokens, Bitbucket App Passwords)',
      'SaaS & Payment Keys (Stripe, Twilio, Slack Webhooks, SendGrid)',
      'Database Connection Strings & Plaintext Passwords',
      'RSA, PGP, and OpenSSH Private Key Headers',
      'JWT Signing Secrets & Auth0 API Credentials',
    ],
    rulesCount: '140+ RegEx Signatures & Entropy Gates',
    averageLatency: '1.2s',
    lastHealthCheck: 'Just now',
    pingMs: 8,
    environmentVars: {
      GITLEAKS_NO_GIT: 'false',
      GITLEAKS_ENABLE_ENTROPY: 'true',
      GITLEAKS_REDACT: 'true',
    },
    documentationUrl: 'https://github.com/gitleaks/gitleaks',
  },
  {
    id: 'trivy',
    name: 'Trivy Software Composition Analysis (SCA)',
    shortName: 'Trivy',
    category: 'SCA',
    status: 'UP',
    version: '0.50.0',
    containerImage: 'aquasec/trivy:0.50.0',
    dockerHubUrl: 'https://hub.docker.com/r/aquasec/trivy',
    dockerHubTagUrl: 'https://hub.docker.com/r/aquasec/trivy/tags?name=0.50.0',
    description:
      'Comprehensive vulnerability scanner identifying CVEs in package lockfiles, open-source dependencies, OS packages, and software bill of materials (SBOM).',
    primaryFunction:
      'Software Composition Analysis (SCA) inspecting npm, Maven, pip, and Go packages against the National Vulnerability Database (NVD) and GitHub Advisory DB.',
    architecture: 'Docker-out-of-Docker (DooD) Ephemeral Container',
    socketPath: '/var/run/docker.sock',
    mounts: [
      { host: '/tmp/jqube/workspaces/sources/{scanId}', container: '/src', mode: 'ro' },
      { host: '/tmp/jqube/workspaces/reports/{scanId}', container: '/reports', mode: 'rw' },
      { host: '/tmp/jqube/cache/trivy', container: '/root/.cache/trivy', mode: 'rw' },
    ],
    command:
      'docker run --rm --volumes-from jqube-scanner aquasec/trivy:0.50.0 fs --scanners vuln,misconfig --format json --output /reports/trivy.json /src',
    commandLines: [
      {
        prompt: '$',
        tokens: [
          { text: 'docker ', color: 'text-sky-400', isBold: true },
          { text: 'run ', color: 'text-emerald-400', isBold: true },
          { text: '--rm \\', color: 'text-amber-300' },
        ],
      },
      {
        tokens: [
          { text: '    --volumes-from ', color: 'text-amber-300' },
          { text: 'jqube-scanner \\', color: 'text-purple-300' },
        ],
      },
      {
        tokens: [
          { text: '    aquasec/trivy:0.50.0 \\', color: 'text-sky-300', isBold: true },
        ],
      },
      {
        tokens: [
          { text: '    fs \\', color: 'text-emerald-400', isBold: true },
        ],
      },
      {
        tokens: [
          { text: '    --scanners ', color: 'text-amber-300' },
          { text: 'vuln,misconfig \\', color: 'text-purple-300' },
        ],
      },
      {
        tokens: [
          { text: '    --format ', color: 'text-amber-300' },
          { text: 'json \\', color: 'text-emerald-300' },
        ],
      },
      {
        tokens: [
          { text: '    --output ', color: 'text-amber-300' },
          { text: '/reports/trivy.json ', color: 'text-purple-300' },
          { text: '/src', color: 'text-zinc-200' },
        ],
      },
    ],
    cpuQuota: '2.0 Cores',
    memoryLimit: '4,096 MB',
    timeoutSeconds: 180,
    supportedTargets: [
      'Maven (pom.xml)',
      'Node.js (package.json, package-lock.json, pnpm-lock.yaml, yarn.lock)',
      'Python (requirements.txt, Pipfile.lock, poetry.lock)',
      'Go (go.mod, go.sum)',
      'Rust (Cargo.lock)',
      'Docker container images & base layers',
    ],
    securityCoverage: [
      'National Vulnerability Database (NVD) CVE Correlator',
      'GitHub Advisory Database (GHSA)',
      'Outdated Transitive Dependencies with Known Exploits',
      'Supply Chain Attack Detection & Malicious Packages',
      'Insecure Configuration & Misconfigurations',
      'Open Source License Compliance (GPL, MIT, Apache 2.0)',
    ],
    rulesCount: '250,000+ CVE Database Definitions',
    averageLatency: '5.2s',
    lastHealthCheck: 'Just now',
    pingMs: 18,
    environmentVars: {
      TRIVY_CACHE_DIR: '/root/.cache/trivy',
      TRIVY_QUIET: 'true',
      TRIVY_NO_PROGRESS: 'true',
      TRIVY_SEVERITY: 'CRITICAL,HIGH,MEDIUM,LOW',
    },
    documentationUrl: 'https://aquasecurity.github.io/trivy/',
  },
  {
    id: 'docker-runtime',
    name: 'Docker DooD Runtime Isolation Daemon',
    shortName: 'Docker Runtime',
    category: 'RUNTIME',
    status: 'UP',
    version: '26.1.4 (API 1.45)',
    containerImage: 'docker:26.1.4-dind',
    dockerHubUrl: 'https://hub.docker.com/_/docker',
    dockerHubTagUrl: 'https://hub.docker.com/layers/library/docker/26.1.4-dind/images',
    description:
      'Sandboxed Docker-out-of-Docker host daemon providing secure containerization, zero host pollution, and automated container teardown after scan completion.',
    primaryFunction:
      'Isolate all scanner processes in ephemeral, memory-capped execution containers with read-only source access and separate report volumes.',
    architecture: 'Host Docker Daemon Socket Unix Domain Binding',
    socketPath: 'unix:///var/run/docker.sock',
    mounts: [
      { host: '/var/run/docker.sock', container: '/var/run/docker.sock', mode: 'rw' },
      { host: '/tmp/jqube/workspaces', container: '/tmp/jqube/workspaces', mode: 'rw' },
    ],
    command: 'dockerd --host=unix:///var/run/docker.sock --storage-driver=overlay2',
    commandLines: [
      {
        prompt: '$',
        tokens: [
          { text: 'dockerd \\', color: 'text-sky-400', isBold: true },
        ],
      },
      {
        tokens: [
          { text: '    --host=', color: 'text-amber-300' },
          { text: 'unix:///var/run/docker.sock \\', color: 'text-purple-300' },
        ],
      },
      {
        tokens: [
          { text: '    --storage-driver=', color: 'text-amber-300' },
          { text: 'overlay2', color: 'text-emerald-300' },
        ],
      },
    ],
    cpuQuota: 'Host Shared (4-8 Cores)',
    memoryLimit: 'Host Shared (8-16 GB)',
    timeoutSeconds: 600,
    supportedTargets: [
      'Linux Container Images (amd64 / arm64)',
      'OCI-compliant container bundles',
      'Ephemeral container sandbox life cycle',
      'Overlay2 copy-on-write storage layers',
    ],
    securityCoverage: [
      'Zero Host Pollution (automatic container removal via --rm)',
      'Read-Only Source Tree Mounting (--read-only)',
      'Restricted Process Capabilities (--cap-drop=ALL)',
      'Non-Root User Containment where supported',
      'Memory and PID exhaustion prevention',
    ],
    rulesCount: 'Kernel Cgroups v2 & Seccomp Profiles',
    averageLatency: '0.4s init',
    lastHealthCheck: 'Just now',
    pingMs: 3,
    environmentVars: {
      DOCKER_HOST: 'unix:///var/run/docker.sock',
      DOCKER_DRIVER: 'overlay2',
    },
    documentationUrl: 'https://docs.docker.com/engine/',
  },
];

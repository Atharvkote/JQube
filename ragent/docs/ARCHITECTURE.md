# R-Agent Architecture Specification

## 1. Architectural Philosophy and Authority Boundaries

R-Agent is the AI remediation component of **JQube**. Its primary objective is to inspect software repositories, comprehend security vulnerability findings, synthesize verifiable minimal code patches, and critically review its own changes.

### The Immutable Authority Boundary
- **JQube Server & JQube Scanner**: Sole authoritative verification, policy enforcement, CI integration, and branch/PR delivery authority.
- **R-Agent**: AI reasoning, AST context extraction, code generation, multi-perspective self-review, and bounded self-correction.
- **Strict Invariant**: R-Agent **NEVER** self-certifies patch verification or acceptance. R-Agent **NEVER** runs target repository test suites or build processes directly on the host. Patches produced by R-Agent are treated as untrusted candidates until independently verified by JQube.

```mermaid
graph LR
    subgraph JQube Platform
        Server["JQUBE-server<br/>(Policy & Governance)"]
        Scanner["JQube-scanner<br/>(Semgrep / Trivy / Gitleaks)"]
    end

    subgraph R-Agent Service
        API["FastAPI Gateway"]
        Context["Context Engine (AST)"]
        Orchestrator["Workflow Orchestrator"]
        GenEngine["Patch Generation Engine"]
        ReviewEngine["5-Perspective Reviewer"]
        Controller["Remediation Controller"]
        DB[(Durable SQLAlchemy DB)]
    end

    Scanner -->|Security Findings| Server
    Server -->|Remediation Request| API
    API --> Orchestrator
    Orchestrator --> Context
    Orchestrator --> GenEngine
    GenEngine --> ReviewEngine
    ReviewEngine --> Orchestrator
    Orchestrator -->|Candidate Patch Artifact| Server
    Server -->|Independent Verification| Scanner
    Scanner -->|Verification Evidence| Server
    Server -->|Feedback Webhook| API
    API --> Controller
    Controller -->|Self-Correction Loop| GenEngine
```

---

## 2. Core Subsystems

### 2.1 Repository Context Engine (`app/context/`)
- **Tree Indexer**: Traverses the repository adhering to `.gitignore`, excluding binaries and files exceeding 500 KB.
- **Source Code Analyzer**: Extracts AST symbols (Python `ast`, Java, JS/TS parser), method definitions, classes, and cross-file calls.
- **Manifest Analyzer**: Parses dependency manifests across Maven (`pom.xml`), Gradle, npm (`package.json`), Python (`requirements.txt`, `pyproject.toml`), Go (`go.mod`), and Rust (`cargo.toml`).
- **Workspace Security**: Strict path traversal prevention, symlink escape checks, prefix-confusion prevention, and secret file pattern redaction (`.env`, `.pem`, `id_rsa`).

### 2.2 Agent Workflow Orchestrator (`app/workflow/`)
- Coordinates the lifecycle across 7 explicit stages:
  1. `REQUEST_INTAKE`: Validates finding schema and workspace containment.
  2. `CONTEXT_ACQUISITION`: Builds AST symbol index and retrieves focused source snippets.
  3. `VULNERABILITY_ANALYSIS`: Identifies root cause, attack scenario, and affected symbols.
  4. `REMEDIATION_PLANNING`: Formulates multi-file implementation steps and regression test requirements.
  5. `PLAN_VALIDATION`: Deterministic graph cycle detection, symbol existence check, and boundary checks.
  6. `EXECUTION_COORDINATION`: Prepares validated execution specifications.
  7. `RESULT_PREPARATION`: Synthesizes candidate patch and review report.

### 2.3 AI Provider Architecture (`app/agents/providers/`)
- **Provider Router**: Centralized router mapping 11 canonical task types to appropriate models.
- **Ollama AI Provider**: Local HTTP client (`http://localhost:11434`) optimized for 16 GB RAM hardware. Bounded to `concurrency=1` via `asyncio.Semaphore` to protect host memory.
- **Google Gemini Provider**: Cloud AI model client (`gemini-3.5-flash`) for deep semantic reasoning.
- **Heuristic AI Provider**: Deterministic rule-based engine providing instant fallback and offline baseline execution.
- **Privacy Enforcement (`AI_LOCAL_ONLY=true`)**: Hard gate completely neutralizing outbound cloud API requests.

### 2.4 Patch Generation Engine (`app/generation/`)
- **File Change Planner**: Translates implementation steps into topological task sequences.
- **Code Generator**: Generates clean, defensively patched code without full-file rewrites where possible.
- **Unified Diff Generator**: Generates standard unified diffs and cryptographically binds patches (`SHA-256`).
- **Workspace Immutability**: Code generation is purely virtual; original files on disk remain strictly unmodified.

### 2.5 Deterministic & Multi-Perspective Review (`app/review/`)
- Evaluates candidate patches across 5 mandatory perspectives:
  1. **Security Reviewer**: Detects residual vulnerabilities and newly introduced anti-patterns.
  2. **Functional Reviewer**: Verifies preserved original business logic and method contracts.
  3. **Compatibility Reviewer**: Verifies framework, language runtime, and library version compatibility.
  4. **Code Quality Reviewer**: Assesses maintainability, naming conventions, and style consistency.
  5. **Test Quality Reviewer**: Assesses regression test coverage and assertion strength.
- **Aggregation**: Computes overall review status (`APPROVED_FOR_VERIFICATION`, `APPROVED_WITH_WARNINGS`, `REQUIRES_CHANGES`, `REJECTED`, `FAILED`).

### 2.6 Remediation Feedback & Self-Correction (`app/verification/`)
- Ingests structured verification feedback from JQube.
- Evaluates failures across build, test, and security rescan categories.
- Translates feedback into targeted correction instructions for the patch generator.
- Bounded loop detection: Halts on repeated patch hashes (oscillation) or exhausted attempt budgets (default: 3).

### 2.7 Durable Persistence Layer (`app/database/`)
- Transactional SQLAlchemy layer with SQLite (default) and PostgreSQL support.
- Stores workflows, stage records, patch artifacts, review results, verification feedback, and audit events.
- Composite idempotency guarantees: Prevents feedback replay or duplicate stage execution.

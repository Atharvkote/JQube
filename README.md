# JQube R-Agent — AI Security Analysis & Automated Remediation Engine

[![Python: 3.12+](https://img.shields.io/badge/python-3.12+-blue.svg)](https://www.python.org/downloads/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg)](https://fastapi.tiangolo.com/)
[![Tests: 216 across 43 modules](https://img.shields.io/badge/tests-216%20collected%20(43%20modules)-blue.svg)](./TESTING.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)

**JQube R-Agent** is the policy-governed AI security analysis, repository intelligence, and automated patch synthesis service for the **JQube** evidence-gated DevSecOps platform.

R-Agent ingests security findings from SAST (**Semgrep**), dependency vulnerability scanners (**Trivy**), and secret detectors (**Gitleaks**), builds an AST-level repository context and knowledge graph, plans single-finding or multi-finding remediation campaigns, synthesizes minimal unified diffs without mutating files on disk, runs an independent 5-perspective patch review, and executes bounded self-correction loops driven by external verification feedback.


## Table of Contents

- [Core Architecture & Authority Boundaries](#core-architecture--authority-boundaries)
- [Key Capabilities](#key-capabilities)
- [Repository Folder Structure](#repository-folder-structure)
- [REST API Endpoints Catalog](#rest-api-endpoints-catalog)
- [Workflow Lifecycle & State Machine](#workflow-lifecycle--state-machine)
- [AI Provider Governance & Routing](#ai-provider-governance--routing)
- [Quick Start](#quick-start)
- [Documentation Index](#documentation-index)
- [License](#license)


## Core Architecture & Authority Boundaries

R-Agent operates behind a strict **Authority Boundary** within the JQube ecosystem (`JQUBE-server`, `JQube-scanner`, `ragent`, `JQube-client`):

- **JQube Server & Scanner**: Sole authority for running builds, executing target repository test suites, re-scanning patches, enforcing delivery policies, and creating GitHub branches/PRs.
- **R-Agent**: Responsible strictly for static repository comprehension, vulnerability analysis, remediation planning, virtual patch generation, multi-perspective code review, and bounded self-correction.
- **Strict Invariant**: R-Agent **never** self-certifies patch acceptance, **never** executes target repository builds or tests on the host, and **never** mutates target repository files on disk (all patches are generated as virtual unified diffs bound with SHA-256 hashes).

```mermaid
flowchart TD
    A["JQube Scanner Finding<br/>(Semgrep / Trivy / Gitleaks)"] --> B["API Auth & Payload Validation<br/>(X-API-Key / Bearer / Correlation ID)"]
    B --> C["Workspace Security Boundary<br/>(Canonical Path & Symlink Checks)"]
    C --> D["Repository Context Engine<br/>(AST Symbols / Manifests / Knowledge Graph)"]
    D --> E["Vulnerability & Root Cause Analysis<br/>(Single Finding or Campaign RCA)"]
    E --> F["Remediation Planning<br/>(Multi-File Steps & Dependency Ordering)"]
    F --> G["Deterministic Plan Validator<br/>(Cycle Detection & Scope Verification)"]
    G --> H["Patch Generation Engine<br/>(Source, Dependency & Test Synthesis)"]
    H --> I["Deterministic Patch Validator<br/>(Syntax, Unified Diff & Anti-Patterns)"]
    I --> J["5-Perspective Review Engine<br/>(Security, Functional, Compat, Quality, Test)"]
    J --> K{"Review Aggregation"}
    K -- "REQUIRES_CHANGES" --> L["Bounded Review Correction Loop"]
    L --> H
    K -- "APPROVED_FOR_VERIFICATION" --> M["Candidate Patch Artifact & Audit Trail<br/>(SQLite / PostgreSQL)"]
    M --> N["JQube Independent Verification<br/>(Containerized Build / Test / Rescan)"]
    N --> O["Verification Feedback Webhook"]
    O --> P["Remediation Controller<br/>(Idempotent & Oscillation-Bounded)"]
    P --> H
```


## Key Capabilities

1. **Repository Context & Intelligence (`ragent/app/context/`)**
   - `.gitignore`-aware tree indexing with file count (`2000`), file size (`500 KB`), depth (`15`), and total byte (`50 MB`) safeguards.
   - Multi-language AST/source symbol extraction (**Python**, **Java**, **JavaScript/TypeScript**) and cross-file call/test relationship mapping.
   - Manifest & dependency parsing across **Maven** (`pom.xml`), **Gradle**, **npm/pnpm/yarn** (`package.json`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), **pip** (`requirements.txt`, `pyproject.toml`), **Go** (`go.mod`), and **Cargo** (`Cargo.toml`).
   - Repository fingerprinting, knowledge graph construction, and deterministic package-manager conflict detection & CVE dependency remediation (`PackageManagerDetector`, `DependencyRemediator`).

2. **Workflow & Campaign Orchestration (`ragent/app/workflow/`)**
   - Formal 7-stage finite state machine (`CREATED` -> `CONTEXT_ACQUISITION` -> `ANALYZING` -> `PLANNING` -> `VALIDATING_PLAN` -> `READY_FOR_EXECUTION` -> `EXECUTION_COORDINATION` -> `COMPLETED`) with cooperative cancellation and strict `InvalidStateTransitionError` enforcement.
   - Deterministic `PlanValidator` checking topological cycles, missing dependencies, symbol existence, path traversal, and verification boundary bypass claims.
   - Multi-finding **Campaign Orchestrator** (`CampaignOrchestrator`) for normalizing, correlating, dependency-ordering, and generating conflict-free atomic patch sets across an entire repository scan.

3. **Repository-Aware Patch Generation (`ragent/app/generation/`)**
   - `FileChangePlanner` and `FileGenerationCoordinator` classify file operations, chain conflicting same-file edits, and synthesize targeted method-level patches, configuration updates, dependency bumps, and regression tests.
   - `GenerationValidator` deterministically rejects syntax errors (Python AST, Java brace/structure, JSON, YAML, XML) and dangerous security anti-patterns (e.g., `eval`, `os.system`, `shell=True`, `pickle.loads`, `verify=False`, `permitAll()`, weak crypto, hardcoded secrets) before review.
   - `PatchConflictDetector` detects overlapping or conflicting multi-file edits in campaign mode.

4. **Independent 5-Perspective Review (`ragent/app/review/`)**
   - Evaluates candidate patches across five specialized perspectives: **Security**, **Functional**, **Compatibility**, **Code Quality**, and **Test Quality** (combining deterministic heuristic reviewers and LLM model reviewers).
   - `ReviewPolicy` and `ReviewAggregator` enforce mandatory reviewer coverage, strict/standard warning thresholds, and targeted `CorrectionInstruction` synthesis with oscillation detection.

5. **Verification Feedback & Bounded Self-Correction (`ragent/app/verification/`)**
   - Ingests JQube verification outcomes (`BUILD_FAILURE`, `TEST_FAILURE`, `SECURITY_RESCAN_FINDING`, `SECRET_DETECTED`, etc.) with `idempotency_key` deduplication, commit/finding revision binding, and stale feedback rejection.
   - `RemediationController` enforces bounded retry budgets (default `3` attempts) and routes failures through `FeedbackAnalyzer`, `RootCauseAnalyzer`, and `CorrectionPlanner`.

6. **Hybrid AI Provider Governance (`ragent/app/agents/providers/`)**
   - `ProviderRouter` maps 11 canonical `TaskType`s across local **Ollama** (`asyncio.Semaphore(1)` bounded for 16 GB RAM hosts), cloud **Google Gemini**, and offline deterministic **HeuristicAIProvider**.
   - Supports `AI_LOCAL_ONLY=true` privacy enforcement, risk-adaptive escalation, automatic circuit-breaking on Gemini quota exhaustion (`429`/`503`), secret redaction prior to transmission, and `ModelInvocationProvenance` tracking.

7. **Durable Enterprise Persistence (`ragent/app/database/`)**
   - SQLAlchemy 2.0 transactional storage supporting **SQLite** (default) and **PostgreSQL** (`psycopg`, `psycopg2`, `asyncpg`) across 6 relational tables (`workflows`, `workflow_stages`, `patch_artifacts`, `review_results`, `verification_feedbacks`, `audit_events`) with configurable retention cleanup.


## Repository Folder Structure

```text
JQube-agent/
├── .gitignore                              # Root Git ignore rules
├── LICENSE                                 # MIT License (Copyright 2026 Atharva Kote)
├── README.md                               # Root project documentation & folder structure (this file)
├── INSTALLATION.md                         # Detailed setup, Docker, Ollama/Gemini & env configuration guide
├── AGENT.md                                # AI coding agent & developer operational guide
├── TESTING.md                              # Detailed test suite inventory, execution & mocking guide
└── ragent/                                 # Core R-Agent FastAPI service & test suite
    ├── .dockerignore                       # Docker build context exclusions
    ├── .env.example                        # Production environment configuration template
    ├── .gitignore                          # Service-level ignore rules
    ├── Dockerfile                          # Multi-stage Python 3.12 slim production container image
    ├── LICENSE                             # MIT License copy
    ├── README.md                           # Service overview README
    ├── docker-compose.yml                  # Multi-container stack (ragent + PostgreSQL 16 + Ollama)
    ├── requirements.txt                    # Python dependencies (FastAPI, Pydantic, SQLAlchemy, GenAI, Pytest)
    ├── app/                                # Application source package
    │   ├── __init__.py
    │   ├── config.py                       # Pydantic Settings loaded from environment / .env
    │   ├── main.py                         # FastAPI app entrypoint, lifespan DB init, CORS & timing middleware
    │   ├── agents/                         # AI agent wrappers & multi-provider subsystem
    │   │   ├── patch_generator.py          # PatchGeneratorAgent entrypoint
    │   │   ├── security_analyst.py         # SecurityAnalystAgent entrypoint
    │   │   ├── verification_engine.py      # Preliminary syntax/scope validator (never self-certifies)
    │   │   └── providers/                  # Unified LLM & heuristic provider abstraction
    │   │       ├── base.py                 # Abstract AIProvider interface
    │   │       ├── factory.py              # Central get_ai_provider() resolver
    │   │       ├── gemini_provider.py      # Google Gemini client + quota circuit breaker + Ollama/heuristic fallback
    │   │       ├── heuristic_provider.py   # Offline deterministic AST & rule-based remediation provider
    │   │       ├── ollama_provider.py      # Local Ollama HTTP client (concurrency=1 semaphore, JSON repair)
    │   │       ├── provider_models.py      # TaskType (11), ProviderType, RoutingContext & Provenance schemas
    │   │       ├── provider_registry.py    # Singleton provider lifecycle & health probing
    │   │       └── provider_router.py      # Task-specific & risk-adaptive routing + AI_LOCAL_ONLY enforcement
    │   ├── context/                        # Repository Context & Intelligence Engine
    │   │   ├── budget.py                   # Token budget allocation & snippet truncation
    │   │   ├── config_analyzer.py          # YAML/JSON/properties configuration inspection
    │   │   ├── dependencies.py             # Multi-ecosystem dependency manifest parser
    │   │   ├── dependency_remediator.py    # Semver checks, transitive tracing & manifest/lockfile remediation
    │   │   ├── detector.py                 # Language, framework & build-system detection
    │   │   ├── engine.py                   # RepositoryContextEngine facade & snapshot cache
    │   │   ├── fingerprint.py              # Deterministic repository & commit fingerprinting
    │   │   ├── gitignore.py                # Gitignore pattern matching via wcmatch
    │   │   ├── knowledge_graph.py          # Cross-file symbol, dependency & test knowledge graph
    │   │   ├── models.py                   # Context & repository intelligence domain models
    │   │   ├── package_manager.py          # Authoritative package manager & lockfile conflict detector
    │   │   ├── retrieval.py                # Focused vulnerability context & snippet retrieval
    │   │   ├── security.py                 # WorkspaceSecurity (boundary, prefix-confusion, symlink & secret checks)
    │   │   ├── snapshot.py                 # Indexed repository snapshot state & commit invalidation
    │   │   ├── source_analyzer.py          # AST parsing for Python, Java, JS/TS
    │   │   ├── symbol_index.py             # Symbol lookup & caller/callee/test relationship index
    │   │   └── tree_indexer.py             # Bounded filesystem traversal & binary exclusion
    │   ├── database/                       # Durable SQLAlchemy 2.0 persistence layer
    │   │   ├── connection.py               # Engine, SessionLocal, init_db() & get_db()
    │   │   ├── models.py                   # ORM models (workflows, stages, patches, reviews, feedbacks, audits)
    │   │   └── repository.py               # DatabaseWorkflowRepository CRUD, idempotency & retention cleanup
    │   ├── evaluation/                     # Automated AI strategy benchmark harness
    │   │   ├── harness.py                  # RemediationEvaluationHarness (ollama-only vs gemini-only vs hybrid)
    │   │   └── models.py                   # EvaluationTask, StrategyEvaluationMetrics & EvaluationReport
    │   ├── generation/                     # Virtual multi-file patch generation subsystem
    │   │   ├── campaign_generator.py       # CampaignCodeGenerator for multi-finding atomic patch sets
    │   │   ├── change_planner.py           # FileChangePlanner & operation classification
    │   │   ├── code_generator.py           # Method-level & full-file code synthesis + unified diff creation
    │   │   ├── conflict_detector.py        # PatchConflictDetector for overlapping multi-file changes
    │   │   ├── coordinator.py              # FileGenerationCoordinator managing retries & file ordering
    │   │   ├── engine.py                   # PatchGenerationEngine orchestrating workflow patch synthesis
    │   │   └── validator.py                # GenerationValidator (syntax checks & security anti-pattern rejection)
    │   ├── review/                         # Independent 5-Perspective Patch Review System
    │   │   ├── review_aggregator.py        # Aggregates reviewer verdicts into final PatchReviewStatus
    │   │   ├── review_context.py           # Builds isolated context for review rounds
    │   │   ├── review_coordinator.py       # Dispatches all 5 reviewers concurrently
    │   │   ├── review_engine.py            # PatchReviewEngine & bounded review correction loop
    │   │   ├── review_models.py            # ReviewerResult, ReviewFinding & policy domain models
    │   │   ├── review_policy.py            # Standard vs strict review policy rules
    │   │   └── reviewers/                  # Specialized reviewer implementations
    │   │       ├── base.py                 # BaseReviewer contract
    │   │       ├── code_quality_reviewer.py# Checks maintainability, TODO stubs & code structure
    │   │       ├── compatibility_reviewer.py# Checks imports, package declarations & runtime compatibility
    │   │       ├── functional_reviewer.py  # Checks preserved contracts & swallowed exceptions
    │   │       ├── heuristic_reviewers.py  # Deterministic rule-based reviewer checks
    │   │       ├── model_reviewers.py      # LLM-backed reviewer parsing & validation
    │   │       ├── security_reviewer.py    # Checks residual vulnerabilities & unsafe patterns
    │   │       └── test_quality_reviewer.py# Checks regression test assertions & coverage quality
    │   ├── routers/                        # FastAPI REST API route modules
    │   │   ├── analysis.py                 # POST /api/v1/agent/analyze
    │   │   ├── campaign.py                 # /api/v1/campaigns/* and /api/v1/repository/* endpoints
    │   │   ├── context.py                  # /api/v1/context/* endpoints
    │   │   ├── health.py                   # GET /health public probe
    │   │   ├── providers.py                # /api/v1/providers/* observability & quota endpoints
    │   │   ├── remediation.py              # POST /api/v1/agent/generate-patch & /verify-patch
    │   │   └── workflow.py                 # /api/v1/workflows/* orchestration, review, feedback & artifacts
    │   ├── schemas/                        # Pydantic v2 API & internal data contracts
    │   │   ├── analysis.py                 # FindingContext, AnalysisRequest & AnalysisResponse
    │   │   ├── campaign_analysis.py        # CampaignAnalysisRequest & CampaignAnalysisResponse
    │   │   ├── campaign_plan.py            # UnifiedCampaignPlan & dependency-ordered campaign tasks
    │   │   ├── context.py                  # Context inspection, indexing & symbol search contracts
    │   │   ├── generation.py               # PatchGenerationResult & GeneratedFileChange
    │   │   ├── remediation.py              # PatchGenerationRequest & PatchGenerationResponse
    │   │   ├── review.py                   # PatchReviewResult & CorrectionInstruction
    │   │   ├── verification.py             # PatchVerificationRequest & PatchVerificationResponse
    │   │   ├── verification_feedback.py    # VerificationFeedback, RemediationDecision & status/history
    │   │   └── workflow.py                 # WorkflowRequest, WorkflowResult, WorkflowStatus & StageName
    │   ├── security/                       # Input sanitization, auth & patch validation
    │   │   ├── auth.py                     # Constant-time X-API-Key / Bearer token verification
    │   │   ├── patch_validator.py          # Unified diff syntax, scope & SHA-256 patch hashing
    │   │   └── sanitizer.py                # SecuritySanitizer (secret redaction & prompt injection defusal)
    │   ├── verification/                   # External verification feedback & self-correction loop
    │   │   ├── correction_planner.py       # Builds targeted correction instructions from feedback
    │   │   ├── failure_classifier.py       # Classifies build, test, security rescan & secret failures
    │   │   ├── feedback_analyzer.py        # Combines failure classification with historical attempt context
    │   │   ├── feedback_models.py          # Internal feedback analysis models
    │   │   ├── feedback_normalizer.py      # Redacts secrets & normalizes paths in feedback payloads
    │   │   ├── feedback_store.py           # Idempotency decision cache & persistence bridge
    │   │   ├── feedback_validator.py       # Validates feedback payload size, revision binding & staleness
    │   │   ├── remediation_controller.py   # RemediationController bounded loop & cancellation
    │   │   └── root_cause_analyzer.py      # Diagnoses why an external verification attempt failed
    │   └── workflow/                       # Multi-stage & campaign orchestration
    │       ├── analysis_coordinator.py     # Stage 3 vulnerability analysis execution
    │       ├── campaign_orchestrator.py    # CampaignOrchestrator & CampaignStateManager
    │       ├── campaign_planner.py         # CampaignRemediationPlanner (dependency ordering & risk tiers)
    │       ├── context.py                  # WorkflowContext & persistent WorkflowStateManager
    │       ├── execution_coordinator.py    # Stage 6 execution specification readiness
    │       ├── orchestrator.py             # AgentWorkflowOrchestrator (Stages 1–7)
    │       ├── plan_validator.py           # Deterministic plan, cycle, path & symbol validator
    │       ├── planner.py                  # RemediationPlanner generating ImplementationSteps
    │       ├── root_cause_engine.py        # CampaignRootCauseEngine (finding normalization & correlation)
    │       └── states.py                   # Formal FSM transition table & InvalidStateTransitionError
    ├── docs/                               # Deep-dive subsystem specifications
    │   ├── API_DOCUMENTATION.md
    │   ├── ARCHITECTURE.md
    │   ├── DATABASE.md
    │   ├── DEPLOYMENT.md
    │   ├── INTEGRATION_WITH_JQUBE.md
    │   ├── PROVIDERS.md
    │   ├── SECURITY.md
    │   ├── TESTING.md
    │   └── WORKFLOW.md
    └── tests/                              # Automated pytest suite (43 modules, 216 tests)
        ├── conftest.py                     # Autouse fixture resetting RAGENT_API_KEY to permissive mode
        └── test_*.py                       # Unit, security boundary, API, persistence & E2E tests
```


## REST API Endpoints Catalog

All endpoints (except `GET /` and `GET /health`) require `X-API-Key` or `Authorization: Bearer <key>` when `RAGENT_API_KEY` is configured. Every response includes `X-Correlation-ID` and `X-Response-Time-MS` headers.

| Group | Method & Path | Description |
|---|---|---|
| **System** | `GET /` | Service metadata and status |
| **System** | `GET /health` | Public liveness/readiness probe and active provider summary |
| **Workflow** | `POST /api/v1/workflows/remediation/pipeline` | Full end-to-end remediation pipeline (Intake -> Patch -> Review -> Correction) |
| **Workflow** | `POST /api/v1/workflows/remediation` | Staged remediation workflow execution (`auto_remediate` configurable) |
| **Workflow** | `GET /api/v1/workflows/{workflow_id}` | Current workflow state, stage timings, and results |
| **Workflow** | `POST /api/v1/workflows/{workflow_id}/cancel` | Cooperative workflow cancellation |
| **Workflow** | `POST /api/v1/workflows/{workflow_id}/generate-patch` | Trigger patch generation for a staged workflow |
| **Workflow** | `POST /api/v1/workflows/{workflow_id}/review-patch` | Run 5-perspective review & bounded correction loop |
| **Workflow** | `GET /api/v1/workflows/{workflow_id}/reviews` | Retrieve review history for a workflow |
| **Workflow** | `GET /api/v1/workflows/{workflow_id}/artifacts` | Retrieve candidate unified diffs, file changes, and review verdict |
| **Workflow** | `GET /api/v1/workflows/{workflow_id}/audit-trail` | Retrieve persistent chronological audit events |
| **Feedback** | `POST /api/v1/workflows/{workflow_id}/verification-feedback` | Ingest JQube verification failure/pass webhook & trigger correction |
| **Feedback** | `GET /api/v1/workflows/{workflow_id}/remediation-status` | Query bounded remediation attempt count & status |
| **Feedback** | `GET /api/v1/workflows/{workflow_id}/remediation-history` | Retrieve full feedback & correction attempt history |
| **Feedback** | `POST /api/v1/workflows/{workflow_id}/cancel-remediation` | Cancel an active feedback remediation loop |
| **Campaigns** | `POST /api/v1/campaigns/analyze` | Normalize & correlate multiple findings across a repository |
| **Campaigns** | `POST /api/v1/campaigns/plan` | Build a dependency-ordered, risk-classified `UnifiedCampaignPlan` |
| **Campaigns** | `POST /api/v1/campaigns/generate` | Generate atomic multi-file patches with conflict detection |
| **Campaigns** | `POST /api/v1/campaigns/correct` | Process campaign verification feedback up to `max_attempts` |
| **Campaigns** | `GET /api/v1/campaigns/{campaign_id}/status` | Query campaign status, fingerprint, and patch-set hash |
| **Repository** | `GET /api/v1/repository/fingerprint` | Compute repository fingerprint (`workspace_path`, optional `commit_sha`) |
| **Repository** | `GET /api/v1/repository/knowledge-graph` | Inspect repository knowledge graph (`workspace_path`) |
| **Context** | `POST /api/v1/context/inspect` | Detect languages, frameworks, and build systems |
| **Context** | `POST /api/v1/context/index` | Build/refresh AST symbol index and repository snapshot |
| **Context** | `POST /api/v1/context/overview` | Retrieve cached/indexed `ProjectOverview` |
| **Context** | `POST /api/v1/context/file` | Safely read a bounded file slice within workspace boundaries |
| **Context** | `POST /api/v1/context/symbols` | Search indexed symbols and cross-file relationships |
| **Context** | `POST /api/v1/context/vulnerability` | Retrieve token-budgeted context around a specific finding |
| **Context** | `POST /api/v1/context/invalidate` | Invalidate cached repository snapshot |
| **Direct Agent** | `POST /api/v1/agent/analyze` | Direct single-finding vulnerability analysis |
| **Direct Agent** | `POST /api/v1/agent/generate-patch` | Direct single-finding patch synthesis |
| **Direct Agent** | `POST /api/v1/agent/verify-patch` | Preliminary unified diff & scope syntax check (non-authoritative) |
| **Providers** | `GET /api/v1/providers` | Provider governance overview (default, fallback, `local_only`, health) |
| **Providers** | `GET /api/v1/providers/health` | Non-inferential connectivity probes for Ollama & Gemini |
| **Providers** | `GET /api/v1/providers/models` | Installed local Ollama models & configured cloud targets |
| **Providers** | `GET /api/v1/providers/routing` | Active 11-task provider routing table |
| **Providers** | `GET /api/v1/providers/quota` | Gemini quota state, Ollama readiness & active engine status |


## Workflow Lifecycle & State Machine

`AgentWorkflowOrchestrator` enforces legal transitions via `app/workflow/states.py`:

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> CONTEXT_ACQUISITION: Workspace validated
    CREATED --> FAILED: Invalid workspace
    CREATED --> CANCELLED

    CONTEXT_ACQUISITION --> ANALYZING: Repository indexed
    CONTEXT_ACQUISITION --> BLOCKED
    CONTEXT_ACQUISITION --> FAILED
    CONTEXT_ACQUISITION --> CANCELLED

    ANALYZING --> PLANNING: Root cause analyzed
    ANALYZING --> BLOCKED
    ANALYZING --> FAILED
    ANALYZING --> CANCELLED

    PLANNING --> VALIDATING_PLAN: Plan generated
    PLANNING --> FAILED
    PLANNING --> CANCELLED

    VALIDATING_PLAN --> READY_FOR_EXECUTION: Plan valid
    VALIDATING_PLAN --> BLOCKED: Insufficient context / approval needed
    VALIDATING_PLAN --> FAILED: Cycles / bad paths
    VALIDATING_PLAN --> CANCELLED

    READY_FOR_EXECUTION --> EXECUTION_COORDINATION: Dispatched
    READY_FOR_EXECUTION --> BLOCKED
    READY_FOR_EXECUTION --> CANCELLED

    EXECUTION_COORDINATION --> COMPLETED: Patches & review ready
    EXECUTION_COORDINATION --> FAILED
    EXECUTION_COORDINATION --> CANCELLED

    COMPLETED --> [*]
    FAILED --> [*]
    BLOCKED --> [*]
    CANCELLED --> [*]
```


## AI Provider Governance & Routing

R-Agent supports a hybrid model strategy governed by `ProviderRouter` (`ragent/app/agents/providers/provider_router.py`):

- **Ollama (Local)**: Used by default for `REPOSITORY_ANALYSIS`, `REMEDIATION_PLANNING`, `CODE_GENERATION`, `PATCH_CORRECTION`, `COMPATIBILITY_REVIEW`, `CODE_QUALITY_REVIEW`, and `VERIFICATION_FEEDBACK_ANALYSIS`. Bounded to `OLLAMA_MAX_CONCURRENT_REQUESTS=1` via `asyncio.Semaphore` and `8192` context length for 16 GB RAM hosts.
- **Google Gemini (Cloud)**: Used by default (when `AI_LOCAL_ONLY=false` and quota is available) for `SECURITY_ANALYSIS`, `SECURITY_REVIEW`, `FUNCTIONAL_REVIEW`, and `TEST_QUALITY_REVIEW`, and via risk-adaptive escalation for `CRITICAL`/`HIGH` or multi-file cross-dependency tasks.
- **Heuristic (`HeuristicAIProvider`)**: Deterministic AST and dependency fallback when cloud/local models are offline or exhausted.


## Quick Start

```bash
cd ragent
python -m venv .venv

# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# Linux / macOS
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Verify the service is online:
- **Health Probe**: [http://localhost:8000/health](http://localhost:8000/health)
- **Swagger UI**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)


## Documentation Index

| Document | Scope |
|---|---|
| [INSTALLATION.md](./INSTALLATION.md) | Step-by-step local, Docker Compose, Ollama, Gemini, PostgreSQL & `.env` setup |
| [AGENT.md](./AGENT.md) | Architecture invariants, module contracts & development rules for AI agents and engineers |
| [TESTING.md](./TESTING.md) | Complete 43-module / 216-test inventory, commands, mocking strategy & environment caveats |
| [ragent/docs/ARCHITECTURE.md](./ragent/docs/ARCHITECTURE.md) | Deep subsystem architecture and boundary diagrams |
| [ragent/docs/WORKFLOW.md](./ragent/docs/WORKFLOW.md) | Stage-by-stage orchestration and sequence diagrams |
| [ragent/docs/API_DOCUMENTATION.md](./ragent/docs/API_DOCUMENTATION.md) | Example JSON payloads and REST contracts |
| [ragent/docs/PROVIDERS.md](./ragent/docs/PROVIDERS.md) | Provider routing table, 16 GB hardware budgeting & provenance |
| [ragent/docs/SECURITY.md](./ragent/docs/SECURITY.md) | Path traversal, symlink, secret redaction & anti-pattern rules |
| [ragent/docs/DATABASE.md](./ragent/docs/DATABASE.md) | SQLAlchemy schema, ER diagram & retention policy |
| [ragent/docs/DEPLOYMENT.md](./ragent/docs/DEPLOYMENT.md) | Docker Compose, Kubernetes manifests & operations troubleshooting |
| [ragent/docs/INTEGRATION_WITH_JQUBE.md](./ragent/docs/INTEGRATION_WITH_JQUBE.md) | End-to-end JQube Server / Scanner integration contracts |


## License

Licensed under the **MIT License**. See [LICENSE](./LICENSE) for full terms.

# AGENT.md — Working Guide for AI Agents & Engineers

This file defines the architectural invariants, module ownership, execution flows, security rules, and verification practices for working on **JQube R-Agent** (`ragent/`). Read this before modifying any source code or tests.


## 1. Non-Negotiable Architectural Invariants

1. **Strict Authority Boundary (No Self-Certification)**
   - R-Agent **never** runs target repository builds, compilers, test suites, or security scanners (`semgrep`, `trivy`, `gitleaks`) on the host.
   - `VerificationEngine` (`ragent/app/agents/verification_engine.py`) performs **preliminary syntax and scope checks only** (`preliminary_only: True`).
   - Authoritative verification belongs exclusively to `JQUBE-server` and `JQube-scanner`. Never add logic or claims such as `AUTHORITATIVE_VERIFIED` or self-certification overrides (`GenerationValidator` and `PlanValidator` explicitly reject them).

2. **Workspace Immutability**
   - Target repositories are **read-only** inputs.
   - All patch synthesis (`PatchGenerationEngine`, `CampaignCodeGenerator`, `DependencyRemediator`) operates in memory and outputs `GeneratedFileChange` payloads containing `original_code`, `patched_code`, and `unified_diff` bound by `SHA-256` (`PatchValidator.compute_patch_hash`).
   - Never write patched files back to the target workspace on disk.

3. **Zero Silent Egress / Privacy Enforcement**
   - When `settings.ai_local_only` (`AI_LOCAL_ONLY=true`) is enabled, all cloud provider calls (Gemini) must be blocked (`LocalOnlyPolicyViolation` on explicit requests, automatic redirection to Ollama on routed tasks).
   - Always sanitize untrusted source code, scanner logs, and feedback payloads via `SecuritySanitizer` (`ragent/app/security/sanitizer.py`) before transmitting prompts to any LLM.

4. **Filesystem & Path Boundary Defense**
   - Every workspace path must pass `WorkspaceSecurity.validate_workspace_root()` and every file path must pass `WorkspaceSecurity.validate_relative_path()` (`ragent/app/context/security.py`).
   - Prefix-confusion (`C:/Project-evil` matching `C:/Project`) and symlink escapes outside `workspace_root` must remain strictly blocked.
   - Secret files (`.env*`, `id_rsa`, `*.pem`, `*.key`, `service-account.json`, etc.) must remain excluded from context indexing.


## 2. Module Ownership & Where Changes Belong

| Subsystem | Directory (`ragent/app/...`) | Key Entrypoints & Responsibilities |
|---|---|---|
| **App & Config** | `main.py`, `config.py` | FastAPI initialization, `lifespan` (`init_db()`), correlation/timing middleware, CORS, `Settings` |
| **HTTP Routers** | `routers/` | `health.py` (public), `workflow.py`, `campaign.py` (`router` + `repo_router`), `context.py`, `providers.py`, `analysis.py`, `remediation.py` |
| **API Contracts** | `schemas/` | Pydantic v2 request/response schemas (`workflow.py`, `campaign_analysis.py`, `campaign_plan.py`, `generation.py`, `review.py`, `verification_feedback.py`, `context.py`, `analysis.py`, `remediation.py`, `verification.py`) |
| **Context Engine** | `context/` | `RepositoryContextEngine` (`engine.py`), `TreeIndexer`, `SourceAnalyzer`, `SymbolIndex`, `ProjectDetector`, `RepositoryFingerprintEngine`, `KnowledgeGraph`, `PackageManagerDetector`, `DependencyRemediator`, `WorkspaceSecurity`, `ContextBudget` |
| **Workflow FSM** | `workflow/` | `AgentWorkflowOrchestrator`, `WorkflowStateManager`, `states.py` (`LEGAL_TRANSITIONS`), `AnalysisCoordinator`, `RemediationPlanner`, `PlanValidator`, `ExecutionCoordinator` |
| **Campaigns** | `workflow/` & `generation/` | `CampaignOrchestrator`, `CampaignStateManager`, `CampaignRootCauseEngine`, `CampaignRemediationPlanner`, `CampaignCodeGenerator`, `PatchConflictDetector` |
| **Patch Generation** | `generation/` | `PatchGenerationEngine`, `FileChangePlanner`, `FileGenerationCoordinator`, `CodeGenerator`, `GenerationValidator` |
| **5-Perspective Review** | `review/` | `PatchReviewEngine`, `ReviewCoordinator`, `ReviewAggregator`, `ReviewPolicy`, and `reviewers/` (`security`, `functional`, `compatibility`, `code_quality`, `test_quality`, `heuristic_reviewers`, `model_reviewers`) |
| **Feedback Loop** | `verification/` | `RemediationController`, `FeedbackValidator`, `FeedbackStore`, `FeedbackNormalizer`, `FeedbackAnalyzer`, `FailureClassifier`, `RootCauseAnalyzer`, `CorrectionPlanner` |
| **AI Providers** | `agents/providers/` | `ProviderRouter`, `ProviderRegistry`, `get_ai_provider()`, `OllamaAIProvider`, `GeminiAIProvider`, `HeuristicAIProvider`, `provider_models.py` |
| **Security** | `security/` | `verify_api_key` (`auth.py`), `PatchValidator`, `SecuritySanitizer` |
| **Persistence** | `database/` | `connection.py` (`init_db`, `get_db`), `models.py` (6 ORM tables), `DatabaseWorkflowRepository` (`repository.py`) |
| **Evaluation** | `evaluation/` | `RemediationEvaluationHarness` (`harness.py`) & `models.py` |


## 3. Core Execution Pipelines (How Data Flows)

### A. Single-Finding Remediation Pipeline (`POST /api/v1/workflows/remediation/pipeline`)
1. **Stage 1 (`REQUEST_INTAKE`)**: `WorkspaceSecurity.validate_workspace_root()` validates containment; creates `WorkflowContext` in `WorkflowStateManager` and persists `CREATED` state.
2. **Stage 2 (`CONTEXT_ACQUISITION`)**: `RepositoryContextEngine.index_repository()` walks the repo (respecting `.gitignore` and limits), parses AST symbols, and retrieves token-budgeted vulnerability context.
3. **Stage 3 (`VULNERABILITY_ANALYSIS`)**: `AnalysisCoordinator` dispatches `TaskType.SECURITY_ANALYSIS` via `ProviderRouter`.
4. **Stage 4 (`REMEDIATION_PLANNING`)**: `RemediationPlanner` synthesizes ordered `ImplementationStep`s (source changes + regression test steps).
5. **Stage 5 (`PLAN_VALIDATION`)**: `PlanValidator` checks path scope, target existence, symbol binding, cyclic dependencies, and verification-boundary compliance.
6. **Stage 6 (`EXECUTION_COORDINATION`)**: `ExecutionCoordinator` builds the `ExecutionRequest`.
7. **Stage 7 (`RESULT_PREPARATION` + Auto-Remediation)**:
   - `PatchGenerationEngine.generate_for_workflow()` runs `FileChangePlanner` -> `FileGenerationCoordinator` -> `GenerationValidator` (syntax + dangerous anti-pattern checks) -> SHA-256 `patch_hash`.
   - `PatchReviewEngine.review_patch()` dispatches all 5 reviewers via `ReviewCoordinator`, aggregates via `ReviewAggregator` + `ReviewPolicy`, and loops up to `max_correction_rounds` with oscillation detection (`seen_patch_hashes`).

### B. Multi-Finding Campaign Pipeline (`/api/v1/campaigns/*`)
1. `POST /api/v1/campaigns/analyze` -> `CampaignOrchestrator.analyze_campaign()` computes `RepositoryFingerprint` and runs `CampaignRootCauseEngine` to normalize and correlate findings.
2. `POST /api/v1/campaigns/plan` -> `CampaignRemediationPlanner.create_campaign_plan()` produces a dependency-ordered, risk-classified `UnifiedCampaignPlan`.
3. `POST /api/v1/campaigns/generate` -> `CampaignCodeGenerator` synthesizes multi-file source, config, dependency, and test patches, checking overlaps via `PatchConflictDetector`.
4. `POST /api/v1/campaigns/correct` -> Consumes scanner verification reports and runs bounded self-correction up to `max_attempts`.

### C. Package Manager & Dependency CVE Remediation (`ragent/app/context/`)
- `PackageManagerDetector.detect()` resolves the authoritative package manager (`npm`, `pnpm`, `yarn`, `mvn`, `gradle`, `pip`, `go`, `cargo`, `dotnet`) using `package.json` `packageManager` field priority, lockfile inspection, README conventions, or explicit user preference.
- If multiple lockfiles conflict without an authoritative signal, it returns `DetectionStatus.CONFLICT` rather than mutating the wrong lockfile.
- `DependencyRemediator` distinguishes `DIRECT_PRODUCTION`, `DIRECT_DEV`, `DIRECT_PEER`, and `TRANSITIVE` dependencies (tracing parent chains in `pnpm-lock.yaml` / `package-lock.json`), checks semver compatibility, and generates manifest/override patches while preserving lockfile integrity.

### D. Closed-Loop JQube Verification Feedback (`POST /api/v1/workflows/{workflow_id}/verification-feedback`)
1. `FeedbackStore.get_idempotent_decision()` returns cached decisions if `idempotency_key` was already processed.
2. `FeedbackValidator.validate_feedback()` enforces payload size, safe relative paths, revision/finding binding, and rejects stale patch hashes (`STALE_FEEDBACK`).
3. `FeedbackAnalyzer` + `FailureClassifier` + `RootCauseAnalyzer` classify build/test/rescan/secret failures.
4. `RemediationController` enforces `DEFAULT_MAX_ATTEMPTS = 3`, triggers `PatchGenerationEngine` (`force_regenerate=True`) + `PatchReviewEngine`, and persists `AuditEventModel` & `VerificationFeedbackModel`.


## 4. AI Provider Routing & Runtime Constraints

### 11 Canonical `TaskType`s (`ragent/app/agents/providers/provider_models.py`)
- **Default Local (Ollama)**: `REPOSITORY_ANALYSIS`, `REMEDIATION_PLANNING`, `CODE_GENERATION`, `PATCH_CORRECTION`, `COMPATIBILITY_REVIEW`, `CODE_QUALITY_REVIEW`, `VERIFICATION_FEEDBACK_ANALYSIS`.
- **Default Cloud (Gemini when `AI_LOCAL_ONLY=false`)**: `SECURITY_ANALYSIS`, `SECURITY_REVIEW`, `FUNCTIONAL_REVIEW`, `TEST_QUALITY_REVIEW`.
- **Risk-Adaptive Selection**: `ProviderRouter.get_route_for_task(task_type, context)` escalates critical/high/multi-file/retry tasks to Gemini (when allowed) and keeps `LOW`/`INFO`/`CONFIG`/`DOCS` single-file tasks local on Ollama.
- **Hardware Concurrency Bound**: `OllamaAIProvider` uses `asyncio.Semaphore(settings.ollama_max_concurrent_requests)` (default `1`) and caps `context_length` at `16384`. Keep all Ollama calls `async` and never bypass the semaphore.
- **Provenance**: Always record or preserve `ModelInvocationProvenance` (`requested_model`, `actual_model`, `is_fallback`, `fallback_reason`, `latency_ms`, `correlation_id`).


## 5. Rules for Modifying Code & Tests

1. **Always Work Inside `ragent/` When Running Python Tools**
   - `app.*` imports resolve relative to `c:\Project\temp\JQube-agent\ragent`. Run `uvicorn` and `pytest` from `ragent/`.
2. **Respect Authentication & Router Mounting**
   - Public routes go in `health.py` (`GET /health`).
   - All other routers in `ragent/app/main.py` are mounted with `dependencies=[Depends(verify_api_key)]`. Do not remove `auth_dep`.
3. **Maintain State Machine Legality**
   - Never assign `ctx.status = ...` directly when a `WorkflowStateManager` / `ctx.transition_to(...)` transition exists; `validate_transition()` guards `LEGAL_TRANSITIONS`.
4. **Update Persistence & Schemas Together**
   - If you add fields to `WorkflowContext` or result schemas that must survive restarts, update `DatabaseWorkflowRepository` (`ragent/app/database/repository.py`) and `models.py`.
5. **Pre-Review Validation Rules**
   - Any new code-generation or dependency-remediation path must flow through `GenerationValidator` / `PatchValidator` so syntax, scope (`..`, `.git/`, system dirs), and security anti-patterns (`eval`, `shell=True`, `verify=False`, `permitAll()`, secrets, self-certification strings) are deterministically checked.
6. **Never Commit Real Credentials or Test Artifacts**
   - Keep `ragent/.env` out of commits (`.gitignore` excludes it) and never hardcode API keys in code or fixtures.


## 6. Known Codebase & Environment Gotchas

Keep these verified behaviors in mind when debugging or running tests:

1. **`OLLAMA_DEFAULT_MODEL` Default Discrepancy**:
   - `ragent/app/config.py` defaults `ollama_default_model` to `"qwen2.5-coder:7b"` when `OLLAMA_DEFAULT_MODEL` is unset, whereas `ragent/.env.example` and several provider/routing tests (`test_ollama_provider.py`, `test_provider_routing.py`, `test_provider_observability_api.py`) assert `"qwen3.5:4b"`. Always ensure `OLLAMA_DEFAULT_MODEL=qwen3.5:4b` is set in `.env` or environment when running those tests.
2. **Host Workspace Fallback in `WorkspaceSecurity.validate_workspace_root()`**:
   - `ragent/app/context/security.py` includes a Windows/Docker host-path fallback targeting `C:/Project/JQube-workspaces/sources` when a requested path does not exist on disk. On machines where `C:/Project/JQube-workspaces/sources` exists, non-existent path checks may resolve into that fallback directory instead of raising `FileNotFoundError` (affecting `test_workspace_path_validation`, `test_api_security_error_handling`, and `test_workflow_fails_on_invalid_workspace`).
3. **`GEMINI_QUOTA_STATE` Default Circuit Breaker**:
   - In `ragent/app/agents/providers/gemini_provider.py`, `GEMINI_QUOTA_STATE["is_exhausted"]` initializes to `True`. When `GeminiAIProvider.is_available()` returns `False`, `_fallback_to_best_alternative()` probes Ollama at `OLLAMA_BASE_URL` before falling back to `HeuristicAIProvider`. In tests mocking Gemini (`test_gemini_provider.py`), a live Ollama daemon or slow network probe can cause `test_mocked_gemini_*` to take extra time or route through Ollama unless `GEMINI_QUOTA_STATE` is reset or Ollama is mocked/offline.
4. **Autouse Test Auth Reset (`ragent/tests/conftest.py`)**:
   - `reset_test_auth_and_state` automatically sets `settings.ragent_api_key = None` before and after every test so API tests run in permissive mode unless a security test explicitly sets `settings.ragent_api_key`.

# Testing Guide & Suite Inventory

This document describes the automated testing architecture, complete test module inventory, execution commands, mocking strategy, and environment requirements for **JQube R-Agent**.


## Table of Contents

1. [Testing Philosophy & Guarantees](#1-testing-philosophy--guarantees)
2. [Complete Test Suite Inventory (43 Modules, 216 Tests)](#2-complete-test-suite-inventory-43-modules-216-tests)
3. [Running Tests](#3-running-tests)
4. [Fixtures, Async Support & Mocking Strategy](#4-fixtures-async-support--mocking-strategy)
5. [Environment Prerequisites & Observed Test Caveats](#5-environment-prerequisites--observed-test-caveats)
6. [Guidelines for Adding New Tests](#6-guidelines-for-adding-new-tests)


## 1. Testing Philosophy & Guarantees

The test suite in `ragent/tests/` enforces four core invariants:

1. **Offline CI Execution**: Unit and API tests mock external HTTP transports (`httpx.MockTransport` for Ollama, `MagicMock` for Google GenAI) and run against `HeuristicAIProvider` when no live daemon is required.
2. **Disk Immutability Verification**: E2E tests (`tests/test_remediation_e2e.py`, `tests/test_generation_engine_e2e.py`) hash workspace files with `SHA-256` before and after remediation to verify zero on-disk mutations.
3. **Authority Boundary Enforcement**: `tests/test_verification_boundary.py` and `tests/test_workflow_plan_validation.py` explicitly assert that R-Agent cannot self-certify authoritative verification.
4. **Strict Security Regression Coverage**: Path traversal, prefix-confusion (`C:/Project-evil` vs `C:/Project`), symlink escapes, secret redaction, prompt injection defusal, API key enforcement (`hmac.compare_digest`), and unsafe code anti-patterns are all covered by dedicated tests.


## 2. Complete Test Suite Inventory (43 Modules, 216 Tests)

Collected via `python -m pytest --collect-only -q` inside `ragent/`:

### 2.1 Repository Context, Intelligence & Dependency Remediation (51 tests)

| Module (`ragent/tests/...`) | Tests | Scope & Verified Behaviors |
|---|---|---|
| `test_context_api.py` | 8 | `/api/v1/context/inspect`, `/index`, `/overview`, `/file`, `/symbols`, `/vulnerability`, `/invalidate`, and security error HTTP mapping |
| `test_context_indexing.py` | 7 | `.gitignore` exclusions, binary detection, secret exclusion, file count/depth limits, traversal & symlink boundaries |
| `test_context_inspection.py` | 7 | Language/framework/build-system detection (Java Spring Boot, React TS, Python FastAPI, mixed, unrecognized, empty, malformed manifests) |
| `test_context_integrity.py` | 5 | File content hashing, Git commit SHA binding, stale index invalidation, token budget truncation, duplicate snippet removal |
| `test_context_retrieval.py` | 2 | Focused vulnerability context retrieval and graceful handling of missing affected files |
| `test_context_security.py` | 5 | Secret redaction on read, secret filename identification, workspace root validation, relative path traversal rejection |
| `test_context_source_analysis.py` | 5 | AST parsing for Java, TypeScript, and Python; malformed source resilience; cross-file symbol relationships |
| `test_dependency_remediation.py` | 12 | `pnpm`/`npm` detection, `packageManager` priority, README/manifest conflict resolution, direct dev & transitive `pnpm` overrides, semver compatibility, non-authoritative lockfile protection |

### 2.2 Workflow Orchestration, Planning & Campaign Intelligence (26 tests)

| Module (`ragent/tests/...`) | Tests | Scope & Verified Behaviors |
|---|---|---|
| `test_agent_pipeline.py` | 1 | Baseline intake, analysis, and patch synthesis pipeline |
| `test_workflow_state_machine.py` | 5 | Legal/illegal transitions, terminal state immutability, stage tracking, cancellation |
| `test_workflow_planning.py` | 2 | Multi-step plan creation and secret remediation config steps |
| `test_workflow_plan_validation.py` | 6 | Non-existent targets, path traversal, forbidden `.git` paths, insufficient context, verification-boundary bypass rejection |
| `test_workflow_execution.py` | 2 | `ExecutionCoordinator` readiness on valid vs. invalid plans |
| `test_workflow_orchestration.py` | 3 | Full workflow run, invalid workspace failure handling, insufficient context blocking |
| `test_workflow_api.py` | 4 | `/api/v1/workflows/remediation`, status lookup, cooperative cancellation, 404/400 responses |
| `test_phase2_campaign_intelligence.py` | 4 | Knowledge graph & fingerprinting, finding normalization & campaign RCA, dependency-ordered campaign planning, multi-file generation & conflict detection |

### 2.3 Patch Generation, Validation & Sanitization (33 tests)

| Module (`ragent/tests/...`) | Tests | Scope & Verified Behaviors |
|---|---|---|
| `test_change_planner.py` | 3 | Method modification ordering, operation classification, auto-chaining conflicting same-file steps |
| `test_code_generator.py` | 3 | Java SQLi method modification, full-file rewrite, Java regression test generation |
| `test_generation_api.py` | 3 | `/api/v1/workflows/{id}/generate-patch` success, 404 not found, blocked workflow rejection |
| `test_generation_contracts.py` | 5 | `GenerationStatus`, `ChangeStrategy`, `FileGenerationTask`, `GeneratedFileChange`, `PatchGenerationResult` contracts |
| `test_generation_engine_e2e.py` | 2 | Multi-file SQLi patch generation and full-file rewrite scenarios |
| `test_generation_retry.py` | 2 | Retry succeeding on second attempt and budget exhaustion failure |
| `test_generation_validation.py` | 8 | Rejection of path traversal, `.git`, stale baseline, Java brace mismatch, Python syntax errors, hardcoded secrets, disabled auth, and bypass claims |
| `test_patch_validator.py` | 5 | `PatchValidator` scope checks, traversal/system path blocking, unified diff header/hunk/prefix validation |
| `test_sanitizer.py` | 3 | AWS/GitHub/private-key secret redaction, prompt injection neutralization, `<tag>` context wrapping |

### 2.4 Independent 5-Perspective Review System (21 tests)

| Module (`ragent/tests/...`) | Tests | Scope & Verified Behaviors |
|---|---|---|
| `test_review_aggregation.py` | 7 | `APPROVED_FOR_VERIFICATION`, `REJECTED`, `REQUIRES_CHANGES`, `INCONCLUSIVE`, `FAILED`, warnings & strict policy |
| `test_review_api.py` | 3 | `/api/v1/workflows/{id}/review-patch`, `/reviews` history retrieval, 404 handling |
| `test_review_correction.py` | 2 | Targeted review defect correction loop and correction budget exhaustion |
| `test_review_integration.py` | 1 | End-to-end Spring Boot SQLi review coordinator integration |
| `test_review_specialized.py` | 8 | Security, Functional, Compatibility, Code Quality, and Test Quality specialized reviewer assertions |

### 2.5 Verification Feedback & Closed-Loop Remediation (43 tests)

| Module (`ragent/tests/...`) | Tests | Scope & Verified Behaviors |
|---|---|---|
| `test_feedback_analysis.py` | 10 | Classification of compilation, test, security rescan, secret, pass, and timeout outcomes; historical weighting; normalizer & correction planner |
| `test_feedback_validation.py` | 11 | Payload size limits, unsafe paths, base commit & finding ID mismatches, stale feedback detection, idempotency caching |
| `test_remediation_api.py` | 9 | `/verification-feedback`, `/remediation-status`, `/remediation-history`, `/cancel-remediation` endpoints |
| `test_remediation_controller.py` | 7 | Retry budget exhaustion, non-code pass/incomplete handling, stale feedback, cancellation, correction cycle |
| `test_remediation_e2e.py` | 3 | Full remediation lifecycle & disk immutability, regression test failure remediation, `pnpm` lockfile preservation |
| `test_verification_boundary.py` | 3 | Refusal of self-certification, distinct SHA-256 hashes per revision, bounded remediation retries |

### 2.6 AI Providers, Routing, Security, Persistence & Evaluation (41 tests)

| Module (`ragent/tests/...`) | Tests | Scope & Verified Behaviors |
|---|---|---|
| `test_gemini_provider.py` | 5 | Missing key fallback, mocked Gemini analysis & patch generation, factory resolution |
| `test_ollama_provider.py` | 11 | Chat, code markdown extraction, finding analysis, patch generation, 404/connection/timeout/empty errors, JSON repair, secret redaction, `/api/tags` health check |
| `test_provider_observability_api.py` | 5 | `/api/v1/providers`, `/health`, `/models` (secrets masked), `/routing`, and `AI_LOCAL_ONLY` reflection |
| `test_provider_routing.py` | 6 | 11-task routing table, risk-adaptive escalation, `AI_LOCAL_ONLY` blocking, fallback provenance, critical task safety |
| `test_database_persistence.py` | 3 | SQLAlchemy workflow recovery after RAM registry clear, feedback idempotency persistence, audit trail recording |
| `test_phase_integration_and_evaluation.py` | 4 | Ollama Phase 3 generation, ModelReviewer JSON parsing & explicit invalid-JSON failure, `RemediationEvaluationHarness` comparison |
| `test_production_security_and_pipeline.py` | 6 | Prefix-confusion rejection, API key auth (`X-API-Key` / `Bearer`), cycle & unknown-dep plan checks, anti-pattern rejection, full pipeline E2E |


## 3. Running Tests

Always execute `pytest` from the `ragent/` directory so `app.*` imports and relative SQLite paths resolve properly.

```bash
cd ragent

# Collect tests without executing
python -m pytest --collect-only -q

# Run the entire suite with short tracebacks
python -m pytest --tb=short

# Run with verbose test names and slowest 10 timings
python -m pytest -v --durations=10
```

### Running Targeted Subsets

```bash
cd ragent

# Context engine & dependency remediation
python -m pytest tests/test_context_*.py tests/test_dependency_remediation.py -v

# Workflow state machine, planning & campaign intelligence
python -m pytest tests/test_workflow_*.py tests/test_phase2_campaign_intelligence.py -v

# Patch generation, validation & security sanitizer
python -m pytest tests/test_generation_*.py tests/test_patch_validator.py tests/test_sanitizer.py -v

# 5-Perspective review & remediation feedback loop
python -m pytest tests/test_review_*.py tests/test_feedback_*.py tests/test_remediation_*.py -v

# Database persistence & production security
python -m pytest tests/test_database_persistence.py tests/test_production_security_and_pipeline.py -v
```


## 4. Fixtures, Async Support & Mocking Strategy

- **Autouse Auth Fixture (`ragent/tests/conftest.py`)**: `reset_test_auth_and_state` resets `settings.ragent_api_key = None` before and after each test so FastAPI `TestClient` tests run cleanly in permissive mode while `test_api_key_authentication_enforcement` can explicitly test `401` enforcement.
- **Async Tests**: `pytest-asyncio>=0.23.0` drives `@pytest.mark.asyncio` tests across provider, workflow, review, and E2E suites.
- **Transport & Client Mocking**:
  - `OllamaAIProvider` accepts an injected `httpx.AsyncClient(transport=httpx.MockTransport(...))` in `tests/test_ollama_provider.py` to deterministically test timeouts, connection failures, malformed JSON repair, and secret redaction without a running Ollama daemon.
  - `GeminiAIProvider` tests inject a mocked `_client` returning synthetic `generate_content` responses.
  - Filesystem tests use pytest's isolated `tmp_path` fixture.


## 5. Environment Prerequisites & Observed Test Caveats

When running the test suite on a developer workstation, be aware of three environment-sensitive behaviors observed in the current codebase:

1. **Expected `OLLAMA_DEFAULT_MODEL=qwen3.5:4b`**:
   - `tests/test_ollama_provider.py`, `tests/test_provider_routing.py`, and `tests/test_provider_observability_api.py` assert that the configured default Ollama model is `qwen3.5:4b` (matching `ragent/.env.example`).
   - If `OLLAMA_DEFAULT_MODEL` is unset in `.env` or set to `qwen2.5-coder:7b` (the fallback in `ragent/app/config.py`), those 5 tests fail with `AssertionError: assert 'qwen2.5-coder:7b' == 'qwen3.5:4b'`.
   - **Fix before running tests**: Ensure `OLLAMA_DEFAULT_MODEL=qwen3.5:4b` in `ragent/.env` or export it in your shell:
     ```powershell
     $env:OLLAMA_DEFAULT_MODEL="qwen3.5:4b"
     ```

2. **Host Path Fallback (`C:/Project/JQube-workspaces/sources`)**:
   - `WorkspaceSecurity.validate_workspace_root()` (`ragent/app/context/security.py`) falls back to `C:/Project/JQube-workspaces/sources` when a non-existent path is passed and that host directory exists on disk.
   - If `C:/Project/JQube-workspaces/sources` exists on your Windows machine, tests expecting `FileNotFoundError` / `404` / `FAILED` for a non-existent workspace (`test_context_api.py::test_api_security_error_handling`, `test_context_security.py::test_workspace_path_validation`, `test_workflow_orchestration.py::test_workflow_fails_on_invalid_workspace`) will instead resolve into that directory.

3. **Gemini Quota Circuit Breaker & Local Ollama Probing**:
   - `ragent/app/agents/providers/gemini_provider.py` initializes `GEMINI_QUOTA_STATE["is_exhausted"] = True`.
   - During `test_gemini_provider.py`, when `GeminiAIProvider.is_available()` is `False`, `_fallback_to_best_alternative()` probes `OLLAMA_BASE_URL` (`http://localhost:11434`). If a local Ollama service is running with installed models, fallback execution may attempt real local inference rather than immediately returning `HeuristicAIProvider` output.


## 6. Guidelines for Adding New Tests

- **Place new modules** under `ragent/tests/test_<subsystem>_<feature>.py` and follow existing naming conventions.
- **Verify zero disk mutation**: Any test exercising `PatchGenerationEngine`, `CampaignCodeGenerator`, or `RemediationController` on a `tmp_path` repo should assert that file SHA-256 digests on disk remain unchanged.
- **Never rely on live external networks**: Always inject `httpx.MockTransport`, `MagicMock`/`AsyncMock`, or `HeuristicAIProvider` so tests stay deterministic in offline CI.
- **Always test negative security boundaries**: Include traversal (`../`), prefix-confusion, `.git/`, secret redaction, and boundary-bypass assertions whenever adding new path-handling or generation features.

# R-Agent Testing Strategy & Verification Evidence

## 1. Testing Philosophy

R-Agent maintains a comprehensive, multi-tiered automated test suite designed for continuous integration.

- **Zero CI External Dependencies**: Ordinary CI builds require no live Ollama daemon, no external network, and no real Google Gemini API keys. External provider transports are mocked using verified contracts.
- **Strict Regressions Policy**: Every bug discovered receives an immutable regression test. Tests are never deleted to force passing suites.
- **Deterministic Assertion of Immutability**: End-to-end tests compute cryptographic SHA-256 hashes of all workspace files before and after remediation generation, asserting zero modifications to disk.

---

## 2. Test Suite Breakdown (199 Tests Across 40 Modules)

| Test Suite / Area | Module Path | Tests | Scope & Verifications |
|---|---|---|---|
| **Pipeline & Intake** | `tests/test_agent_pipeline.py` | 1 | Basic intake, analysis, and patch synthesis flow. |
| **Change Planner** | `tests/test_change_planner.py` | 3 | Multi-file task planning, auto-chaining, topological sort. |
| **Code Generator** | `tests/test_code_generator.py` | 3 | Method-level modification, diff generation, syntax parsing. |
| **Context API** | `tests/test_context_api.py` | 8 | Inspection, indexing, file context, and symbol REST endpoints. |
| **Context Indexing** | `tests/test_context_indexing.py` | 7 | Directory traversal, `.gitignore` compliance, size filters. |
| **Context Inspection** | `tests/test_context_inspection.py` | 7 | Primary language, frameworks, and build tool detection. |
| **Context Integrity** | `tests/test_context_integrity.py` | 5 | Commit SHA tracking, file hashing, and cache invalidation. |
| **Context Retrieval** | `tests/test_context_retrieval.py` | 2 | Focused snippet retrieval and token budget budgeting. |
| **Context Security** | `tests/test_context_security.py` | 5 | Path traversal, symlink resolution, and secret file exclusion. |
| **Source Analysis** | `tests/test_context_source_analysis.py` | 5 | AST parsing for Python, Java, JS/TS; class/method calls. |
| **Database Persistence** | `tests/test_database_persistence.py` | 3 | Workflow recovery after RAM clear, feedback idempotency, audit trail. |
| **Feedback Analysis** | `tests/test_feedback_analysis.py` | 10 | Classification of build, test, and rescan failures. |
| **Feedback Validation** | `tests/test_feedback_validation.py` | 11 | Validation of incoming JQube webhook feedback payloads. |
| **Gemini Provider** | `tests/test_gemini_provider.py` | 5 | Credentials, retries, backoff, and local-only blocking. |
| **Generation API** | `tests/test_generation_api.py` | 3 | Staged patch generation REST endpoints. |
| **Generation Contracts**| `tests/test_generation_contracts.py` | 5 | Pydantic schema validation and unified diff standards. |
| **Generation Engine E2E**| `tests/test_generation_engine_e2e.py`| 2 | End-to-end patch generation across multi-file repositories. |
| **Generation Retry** | `tests/test_generation_retry.py` | 2 | Retry policies upon structural/syntax validation errors. |
| **Generation Validation**| `tests/test_generation_validation.py`| 8 | Syntax checking for Java, Python, JSON, XML, YAML. |
| **Ollama Provider** | `tests/test_ollama_provider.py` | 11 | Concurrency bounds, timeouts, structured JSON repair. |
| **Patch Validator** | `tests/test_patch_validator.py` | 5 | Unified diff header, hunk, and format verification. |
| **Phase Integration** | `tests/test_phase_integration_and_evaluation.py` | 4 | Ollama code generation, ModelReviewer parsing, benchmark harness. |
| **Production Security** | `tests/test_production_security_and_pipeline.py` | 6 | Prefix confusion, API key auth, cycle detection, full pipeline. |
| **Provider Observability**| `tests/test_provider_observability_api.py`| 5 | `/api/v1/providers`, `/health`, `/models`, `/routing` endpoints. |
| **Provider Routing** | `tests/test_provider_routing.py` | 6 | 11 task routing, risk-adaptive selection, local-only enforcement. |
| **Remediation API** | `tests/test_remediation_api.py` | 9 | Feedback intake and status query REST endpoints. |
| **Remediation Controller**| `tests/test_remediation_controller.py`| 7 | Feedback state machine and remediation actions. |
| **Remediation E2E** | `tests/test_remediation_e2e.py` | 2 | Complete lifecycle with JQube verification failure & correction. |
| **Review Aggregation** | `tests/test_review_aggregation.py` | 7 | Policy aggregation across 5 reviewer results. |
| **Review API** | `tests/test_review_api.py` | 3 | Review endpoints and history retrieval. |
| **Review Correction** | `tests/test_review_correction.py` | 2 | Targeted instruction formulation from review defects. |
| **Review Integration** | `tests/test_review_integration.py` | 1 | Multi-perspective review coordinator execution. |
| **Review Specialized** | `tests/test_review_specialized.py` | 8 | Independent checks for Security, Functional, Quality, etc. |
| **Sanitizer** | `tests/test_sanitizer.py` | 3 | Prompt injection neutralization and secret pattern redaction. |
| **Verification Boundary**| `tests/test_verification_boundary.py`| 3 | Assertion that R-Agent refuses self-certification. |
| **Workflow API** | `tests/test_workflow_api.py` | 4 | Orchestrator endpoints, cancellation, and retrieval. |
| **Workflow Execution** | `tests/test_workflow_execution.py` | 2 | Execution coordinator stage transitions. |
| **Workflow Orchestration**| `tests/test_workflow_orchestration.py`| 3 | Multi-stage orchestration from intake to coordination. |
| **Plan Validation** | `tests/test_workflow_plan_validation.py` | 6 | Boundary checks, symbol matching, cycle detection. |
| **Workflow Planning** | `tests/test_workflow_planning.py` | 2 | Step construction, regression test step creation. |
| **Workflow State Machine**| `tests/test_workflow_state_machine.py`| 5 | Legal and illegal state transitions. |
| **Total** | **40 Test Modules** | **199** | **100% Passing** |

---

## 3. Running the Test Suite

```bash
# Execute entire test suite
pytest --tb=short

# Execute with detailed duration output
pytest -v --durations=10

# Execute specific sub-suite (e.g. Security & Database)
pytest tests/test_production_security_and_pipeline.py tests/test_database_persistence.py -v
```

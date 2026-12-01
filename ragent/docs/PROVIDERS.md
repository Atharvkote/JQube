# Model Provider Architecture & Routing Specification

## 1. Multi-Provider Strategy

R-Agent is completely provider-independent. It orchestrates local inference (Ollama) and cloud intelligence (Google Gemini) through a unified abstraction layer, governed by deterministic fallback and strict privacy policies.

```mermaid
graph TD
    subgraph Agent Task Types
        T1["CODE_GENERATION"]
        T2["SECURITY_REVIEW"]
        T3["SECURITY_ANALYSIS"]
        T4["REMEDIATION_PLANNING"]
        T5["PATCH_CORRECTION"]
    end

    Router["ProviderRouter<br/>(Task, Complexity, Risk, & Local-Only Aware)"]
    T1 --> Router
    T2 --> Router
    T3 --> Router
    T4 --> Router
    T5 --> Router

    subgraph Providers
        Ollama["OllamaAIProvider<br/>(Local qwen3.5:4b)"]
        Gemini["GeminiAIProvider<br/>(Cloud gemini-3.5-flash)"]
        Heuristic["HeuristicAIProvider<br/>(Deterministic Fallback)"]
    end

    Router -- "Local Fast Tasks" --> Ollama
    Router -- "Complex / Critical Tasks" --> Gemini
    Router -- "Local-Only Enforced" --> Ollama
    Router -- "Provider Unavailable / Fallback" --> Heuristic
```

---

## 2. Hardware Budgeting & Constraints (16 GB Machine)

To guarantee that R-Agent and Ollama can run reliably alongside the developer operating system, IDE, and browsers without triggering system thrashing or out-of-memory crashes:

| Resource | Allocation | Rationale |
|---|---|---|
| Model Name | `qwen3.5:4b` | Highly capable 4-billion parameter coding model requiring ~3.2 GB RAM in Q4 quantization. |
| Context Length | 8,192 tokens | Sufficient for comprehensive vulnerability snippets without exploding KV-cache memory. |
| Concurrency Limit | `1` | Strictly enforced via `asyncio.Semaphore(1)`. Eliminates simultaneous inference spikes. |
| Timeout Limit | 180 seconds | Prevents hung inference threads from starving system queues. |
| Keep-Alive | `5m` | Keeps model weights cached in memory for active remediation rounds, then releases memory. |

---

## 3. Active Task Routing Table

The default production routing policy maps the 11 canonical agent responsibilities as follows:

| # | Task Type | Default Provider | Target Model | Routing Rationale |
|---|---|---|---|---|
| 1 | `REPOSITORY_ANALYSIS` | Ollama | `qwen3.5:4b` | Fast local tokenization of AST structures and references. |
| 2 | `SECURITY_ANALYSIS` | Gemini | `gemini-3.5-flash` | Requires deep threat reasoning, CWE/CVE context, and impact evaluation. |
| 3 | `REMEDIATION_PLANNING` | Ollama | `qwen3.5:4b` | Structured multi-file step planning following established patterns. |
| 4 | `CODE_GENERATION` | Ollama | `qwen3.5:4b` | Local code synthesis preserves proprietary source privacy. |
| 5 | `PATCH_CORRECTION` | Ollama | `qwen3.5:4b` | Iterative, fast targeted modifications based on review feedback. |
| 6 | `SECURITY_REVIEW` | Gemini | `gemini-3.5-flash` | Independent model family prevents generator blind spots. |
| 7 | `FUNCTIONAL_REVIEW` | Gemini | `gemini-3.5-flash` | Complex semantic contract and invariant verification. |
| 8 | `COMPATIBILITY_REVIEW`| Ollama | `qwen3.5:4b` | Syntax and library import verification. |
| 9 | `CODE_QUALITY_REVIEW` | Ollama | `qwen3.5:4b` | Naming conventions, structure, and maintainability checks. |
| 10| `TEST_QUALITY_REVIEW` | Gemini | `gemini-3.5-flash` | Assertion strength and edge-case payload validation. |
| 11| `VERIFICATION_FEEDBACK_ANALYSIS` | Ollama | `qwen3.5:4b` | Fast classification of compiler/test failure logs. |

---

## 4. Privacy & Local-Only Mode (`AI_LOCAL_ONLY=true`)

When `AI_LOCAL_ONLY=true` is set:
1. All cloud requests (Google Gemini) are strictly blocked.
2. `GeminiAIProvider.is_available()` returns `False`.
3. Tasks normally routed to Gemini are automatically redirected to Ollama.
4. If an explicit request demands Gemini while local-only is active, `LocalOnlyPolicyViolation` is raised. Zero data leaves the local boundary.

---

## 5. Invocation Provenance Tracking

Every AI model invocation produces a cryptographically bound `ModelInvocationProvenance` record:
```json
{
  "invocation_id": "inv-0da3533d34ca",
  "workflow_id": "wf-custom-001",
  "task_type": "CODE_GENERATION",
  "requested_provider": "ollama",
  "actual_provider": "ollama",
  "requested_model": "qwen3.5:4b",
  "actual_model": "qwen3.5:4b",
  "is_fallback": false,
  "fallback_reason": null,
  "latency_ms": 342.5,
  "token_usage": {"prompt_tokens": 1250, "completion_tokens": 180, "total_tokens": 1430},
  "success": true,
  "timestamp": "2026-11-15T00:00:01Z"
}
```

---

## 6. Model Evaluation Harness

R-Agent includes an automated benchmark evaluation harness (`app/evaluation/harness.py`):
```bash
# Run comparison programmatically
from app.evaluation.harness import RemediationEvaluationHarness
report = await RemediationEvaluationHarness.run_full_comparison()
```
It computes and compares success rates, syntax validity, average latency, and fallback frequencies across:
1. **Ollama-only strategy**
2. **Gemini-only strategy**
3. **Hybrid strategy (recommended production configuration)**

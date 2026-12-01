# R-Agent Workflow Lifecycle & Orchestration

## 1. Remediation State Machine

R-Agent models remediation workflows as a formal finite state machine (`app/workflow/states.py`). Illegal state transitions are strictly blocked with `InvalidStateTransitionError`.

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> CONTEXT_ACQUISITION: Validate workspace root
    CREATED --> FAILED: Invalid workspace path
    CREATED --> CANCELLED: Operator cancellation

    CONTEXT_ACQUISITION --> ANALYZING: Context indexed & retrieved
    CONTEXT_ACQUISITION --> BLOCKED: Context budget or read error
    CONTEXT_ACQUISITION --> FAILED
    CONTEXT_ACQUISITION --> CANCELLED

    ANALYZING --> PLANNING: Root cause identified
    ANALYZING --> BLOCKED: Uninterpretable finding
    ANALYZING --> FAILED
    ANALYZING --> CANCELLED

    PLANNING --> VALIDATING_PLAN: Plan synthesized
    PLANNING --> FAILED
    PLANNING --> CANCELLED

    VALIDATING_PLAN --> READY_FOR_EXECUTION: Plan valid
    VALIDATING_PLAN --> BLOCKED: Insufficient context / human review
    VALIDATING_PLAN --> FAILED: Cyclic dependencies / invalid paths
    VALIDATING_PLAN --> CANCELLED

    READY_FOR_EXECUTION --> EXECUTION_COORDINATION: Dispatch tasks
    READY_FOR_EXECUTION --> BLOCKED
    READY_FOR_EXECUTION --> CANCELLED

    EXECUTION_COORDINATION --> COMPLETED: Orchestration completed
    EXECUTION_COORDINATION --> FAILED: Generation error
    EXECUTION_COORDINATION --> CANCELLED

    COMPLETED --> [*]
    FAILED --> [*]
    BLOCKED --> [*]
    CANCELLED --> [*]
```

---

## 2. End-to-End Remediation Sequence

```mermaid
sequenceDiagram
    autonumber
    actor JQube as JQube Platform
    participant API as R-Agent API
    participant Orch as Workflow Orchestrator
    participant Ctx as Context Engine
    participant Router as Provider Router
    participant Gen as Patch Generator
    participant Val as Deterministic Validator
    participant Rev as Review Engine
    participant DB as Durable Persistence

    JQube->>API: POST /api/v1/workflows/remediation/pipeline (FindingContext)
    API->>Orch: run_workflow(request)
    Orch->>DB: Record CREATED state
    Orch->>Ctx: Index repository & retrieve symbols
    Ctx-->>Orch: AST Symbols, dependencies, snippet
    Orch->>Router: Route task: SECURITY_ANALYSIS
    Router-->>Orch: AnalysisResponse (Root cause, attack scenario)
    Orch->>Router: Route task: REMEDIATION_PLANNING
    Router-->>Orch: RemediationPlan (Multi-file implementation steps)
    Orch->>Orch: Validate Plan (Cycle detection, symbol checks)
    
    alt Plan is Invalid or Cyclic
        Orch->>DB: Record FAILED state
        Orch-->>API: WorkflowResult(FAILED, errors)
        API-->>JQube: HTTP 200 (Result contains failure details)
    else Plan is Valid
        Orch->>Gen: generate_for_workflow(workflow_id)
        Gen->>Router: Route task: CODE_GENERATION
        Router-->>Gen: Patched code candidate
        Gen->>Val: Validate syntax, diff, & security anti-patterns
        Val-->>Gen: Validation Passed
        Gen-->>Orch: PatchGenerationResult(patch_hash, unified_diff)
        
        loop Self-Correction Loop (Up to max_correction_rounds)
            Orch->>Rev: review_patch(workflow_id)
            Rev->>Router: Route 5 Reviewer perspectives
            Router-->>Rev: Review findings
            alt Review REQUIRES_CHANGES and round < max
                Rev->>Gen: Regenerate patch with targeted defect corrections
                Gen-->>Rev: New Patch Candidate
            else Approved or Budget Exhausted
                Rev-->>Orch: Final PatchReviewResult
            end
        end

        Orch->>DB: Save final state, patch, and review
        Orch-->>API: WorkflowResult(COMPLETED, PatchArtifact, ReviewResult)
        API-->>JQube: Return candidate remediation artifact
    end
```

---

## 3. Cooperative Cancellation & Timeouts

### 3.1 Cancellation
Workflows can be cancelled at any point prior to reaching a terminal state via `POST /api/v1/workflows/{workflow_id}/cancel`.
- Cancellation is thread-safe and updates persistent storage.
- Sub-tasks inspect `WorkflowContext.status` before executing expensive LLM inferences.

### 3.2 Timeouts & Concurrency
- **Ollama Inferences**: Capped at 180 seconds per generation, 10 seconds connection timeout.
- **Gemini Inferences**: Capped at 30 seconds per request, exponential backoff with 3 retries.
- **Local Semaphore**: Strictly bounds Ollama to 1 concurrent request to prevent out-of-memory lockups on 16 GB machines.

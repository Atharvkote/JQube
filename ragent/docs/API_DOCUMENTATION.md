# R-Agent REST API Documentation

## 1. Overview & Authentication

R-Agent exposes a high-performance REST API built with FastAPI.

- **Base URL**: `http://localhost:8000`
- **Interactive Documentation**: Swagger UI at `/docs`, ReDoc at `/redoc`
- **Request Tracing**: All requests receive or generate an `X-Correlation-ID` header. Response times are returned in `X-Response-Time-MS`.

### Authentication
When `RAGENT_API_KEY` is configured in `.env`, all protected endpoints require authentication via either:
- Header: `X-API-Key: <your_api_key>`
- Header: `Authorization: Bearer <your_api_key>`

If `RAGENT_API_KEY` is not set (development/testing mode), requests are processed without authentication.

---

## 2. API Endpoints Catalog

### 2.1 Workflow & Pipeline Operations

#### `POST /api/v1/workflows/remediation/pipeline`
Executes the full end-to-end remediation pipeline (Intake $\rightarrow$ Analysis $\rightarrow$ Planning $\rightarrow$ Patch Generation $\rightarrow$ Independent Review $\rightarrow$ Self-Correction $\rightarrow$ Final Artifact).

**Request Body:**
```json
{
  "workspace_path": "C:/Project/demo-app",
  "workflow_id": "wf-custom-001",
  "model_provider": "ollama",
  "finding": {
    "finding_id": "find-101",
    "rule_id": "java.sql.sqli",
    "title": "SQL Injection in UserService",
    "severity": "HIGH",
    "file_path": "src/main/java/net/jqube/UserService.java",
    "line_number": 42,
    "cwe": "CWE-89",
    "scanner": "semgrep",
    "code_snippet": "String sql = \"SELECT * FROM users WHERE name = '\" + name + \"'\";"
  },
  "auto_remediate": true,
  "max_correction_rounds": 2,
  "strict_review_policy": false
}
```

**Response (HTTP 200):**
```json
{
  "workflow_id": "wf-custom-001",
  "final_status": "COMPLETED",
  "finding_id": "find-101",
  "repository_path": "C:/Project/demo-app",
  "commit_sha": null,
  "remediation_plan": {
    "plan_id": "plan-abc123",
    "objective": "Apply parameterized PreparedStatement to prevent SQL injection",
    "target_files": ["src/main/java/net/jqube/UserService.java"]
  },
  "patch_generation_result": {
    "generation_id": "gen-xyz789",
    "generation_status": "COMPLETED",
    "patch_hash": "sha256_hash_value",
    "changed_files": ["src/main/java/net/jqube/UserService.java"]
  },
  "latest_review": {
    "review_id": "rev-456",
    "review_status": "APPROVED_FOR_VERIFICATION",
    "review_round": 1
  },
  "stage_results": [
    {"stage_name": "REQUEST_INTAKE", "status": "COMPLETED", "duration_ms": 1.2},
    {"stage_name": "CONTEXT_ACQUISITION", "status": "COMPLETED", "duration_ms": 45.3},
    {"stage_name": "VULNERABILITY_ANALYSIS", "status": "COMPLETED", "duration_ms": 120.1},
    {"stage_name": "REMEDIATION_PLANNING", "status": "COMPLETED", "duration_ms": 85.4},
    {"stage_name": "PLAN_VALIDATION", "status": "COMPLETED", "duration_ms": 3.8},
    {"stage_name": "EXECUTION_COORDINATION", "status": "COMPLETED", "duration_ms": 2.1},
    {"stage_name": "RESULT_PREPARATION", "status": "COMPLETED", "duration_ms": 850.5}
  ],
  "created_at": "2026-11-15T00:00:00Z",
  "completed_at": "2026-11-15T00:00:01Z",
  "total_duration_ms": 1108.4
}
```

---

#### `GET /api/v1/workflows/{workflow_id}`
Retrieves current workflow status and execution metadata.

#### `POST /api/v1/workflows/{workflow_id}/cancel`
Cooperatively cancels an active workflow execution.

#### `POST /api/v1/workflows/{workflow_id}/generate-patch`
Triggers candidate patch generation for an existing staged workflow.

#### `POST /api/v1/workflows/{workflow_id}/review-patch`
Executes independent 5-perspective review with bounded self-correction loops.

#### `GET /api/v1/workflows/{workflow_id}/artifacts`
Returns candidate patch unified diffs, modified contents, and review results.

#### `GET /api/v1/workflows/{workflow_id}/audit-trail`
Returns the complete chronological database audit event history for the workflow.

---

### 2.2 Verification Feedback Operations

#### `POST /api/v1/workflows/{workflow_id}/verification-feedback`
Ingests JQube independent verification outcomes (build failure, regression failure, or security rescan finding) and determines next remediation actions.

**Request Body:**
```json
{
  "feedback_id": "fb-201",
  "idempotency_key": "idem-fb-201",
  "workflow_id": "wf-custom-001",
  "finding_id": "find-101",
  "generation_id": "gen-xyz789",
  "patch_hash": "sha256_hash_value",
  "verification_attempt_id": "v-attempt-1",
  "verification_status": "FAILED",
  "feedback_category": "SECURITY_RESCAN_FINDING",
  "summary": "Semgrep rescan detected query concatenation persists on line 45",
  "created_at": "2026-11-15T00:02:00Z",
  "failure_context": {
    "rule_id": "java.sql.sqli",
    "message": "Dynamic SQL interpolation detected",
    "affected_file": "src/main/java/net/jqube/UserService.java",
    "line_number": 45
  },
  "affected_files": ["src/main/java/net/jqube/UserService.java"]
}
```

**Response (HTTP 200):**
```json
{
  "workflow_id": "wf-custom-001",
  "feedback_id": "fb-201",
  "attempt_number": 2,
  "max_attempts": 3,
  "remediation_status": "READY_FOR_VERIFICATION",
  "action_taken": "CORRECTED_AND_REVIEWED",
  "blocking": false,
  "notes": "Generated revised candidate patch incorporating rescan feedback.",
  "candidate_patch_result": { ... },
  "candidate_review_result": { ... }
}
```

---

### 2.3 Provider Observability Operations

#### `GET /api/v1/providers`
Returns provider health, active default model, local-only privacy status, and fallback state.

#### `GET /api/v1/providers/health`
Probes Ollama daemon and configured cloud providers for connectivity without invoking inference.

#### `GET /api/v1/providers/models`
Lists available models in Ollama and configured cloud targets. All secrets are masked.

#### `GET /api/v1/providers/routing`
Returns the active task-to-provider routing policy table across all 11 task types.

---

### 2.4 Health & System Operations

#### `GET /health`
Public liveness and readiness probe for container orchestrators (Kubernetes / Docker Compose).
```json
{
  "status": "healthy",
  "service": "ragent",
  "version": "1.0.0",
  "active_provider": "ollama (qwen3.5:4b)"
}
```

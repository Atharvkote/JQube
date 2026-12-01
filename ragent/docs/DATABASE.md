# Database Architecture & Persistence Specification

## 1. Overview & Storage Strategy

R-Agent replaces fragile in-memory caches with durable, ACID-compliant persistence using SQLAlchemy 2.0.

- **Development / Embedded**: SQLite (`sqlite:///./ragent.db`) with zero external service dependencies.
- **Production**: PostgreSQL (`postgresql+asyncpg://...` or `postgresql://...`) configured via `DATABASE_URL`.
- **Multi-Worker Safety**: Workflow state, patches, and feedback records are durably committed to the database, allowing multiple FastAPI workers to coordinate workflows safely.

```mermaid
erDiagram
    workflows ||--o{ workflow_stages : "contains"
    workflows ||--o{ patch_artifacts : "generates"
    workflows ||--o{ review_results : "evaluated by"
    workflows ||--o{ verification_feedbacks : "receives"
    workflows ||--o{ audit_events : "tracks"

    workflows {
        string workflow_id PK
        string finding_id
        string repository_path
        string commit_sha
        string status
        text request_json
        text remediation_plan_json
        text patch_result_json
        text latest_review_json
        string created_at
        string updated_at
    }

    workflow_stages {
        int id PK
        string workflow_id FK
        string stage_name
        string status
        float duration_ms
        string started_at
        string completed_at
    }

    patch_artifacts {
        string generation_id PK
        string workflow_id FK
        string patch_hash
        string status
        text patch_json
        string created_at
    }

    review_results {
        string review_id PK
        string workflow_id FK
        string generation_id
        string review_status
        int review_round
        text review_json
        string created_at
    }

    verification_feedbacks {
        string feedback_id PK
        string idempotency_key UK
        string workflow_id FK
        string verification_status
        text feedback_json
        text decision_json
        string created_at
    }

    audit_events {
        string event_id PK
        string workflow_id FK
        string event_type
        text details_json
        string created_at
    }
```

---

## 2. Table Specifications

### 2.1 `workflows`
Primary table tracking remediation lifecycles from intake to completion.
- `workflow_id`: Unique identifier (UUID or client-supplied correlation key).
- `status`: Current state machine status (`CREATED`, `CONTEXT_ACQUISITION`, `ANALYZING`, `PLANNING`, `COMPLETED`, `FAILED`, `BLOCKED`, `CANCELLED`).
- Serialized state columns store validated Pydantic models for fast recovery upon server restart.

### 2.2 `workflow_stages`
Granular duration and execution status tracking across all 7 lifecycle stages. Cascades on workflow deletion.

### 2.3 `patch_artifacts`
Stores cryptographically verified candidate patch artifacts and unified diffs.
- Keyed by `generation_id` and indexed by `patch_hash`.

### 2.4 `review_results`
Stores detailed results of independent 5-perspective reviews and bounded correction rounds.

### 2.5 `verification_feedbacks`
Stores JQube independent verification outcomes.
- `idempotency_key`: **Unique index constraint** guaranteeing that webhook feedback cannot be replayed or processed multiple times.

### 2.6 `audit_events`
Immutable, append-only security and operational audit trail recording state transitions, patch creations, and reviews.

---

## 3. Maintenance & Retention Policy

To manage database growth in high-throughput enterprise environments:
```python
from app.database.repository import DatabaseWorkflowRepository

# Deletes workflows, stages, and associated artifacts older than retention period (default: 30 days)
deleted_count = DatabaseWorkflowRepository.cleanup_expired_workflows(retention_days=30)
```
Configured via `WORKFLOW_RETENTION_DAYS` in `.env`.

# JQube R-Agent — AI Security Analysis & Remediation Engine

[![Tests: Passing](https://img.shields.io/badge/tests-199%20passed-brightgreen.svg)]()
[![Python: 3.12](https://img.shields.io/badge/python-3.12-blue.svg)]()
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg)]()
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)]()

R-Agent is the intelligent, policy-governed AI remediation service of **JQube**, an evidence-gated DevSecOps automated security remediation platform.

R-Agent ingests security findings from SAST (Semgrep), dependency scanners (Trivy), and secret detectors (Gitleaks), performs deep static AST code analysis, devises multi-file remediation plans, synthesizes verifiable unified patches, conducts independent 5-perspective reviews, and executes self-correction loops.

---

## Key Capabilities

- **Repository Context Engine (Phase 1)**: AST symbol parsing (Python, Java, JS/TS), dependency manifest extraction (Maven, Gradle, npm, pip, Cargo, Go), cross-file call and test relationship mapping, and gitignore-aware tree indexing.
- **Agent Workflow Orchestrator (Phase 2)**: Formal 7-stage finite state machine with strict state transitions, deterministic plan validation, and cycle detection.
- **Repository-Aware Patch Generation (Phase 3)**: Synthesizes minimal, unified diffs with cryptographic baseline hash verification, workspace immutability enforcement, and syntax verification.
- **Independent 5-Perspective Review System (Phase 4)**: Evaluates candidate patches across Security, Functional, Compatibility, Code Quality, and Test Quality perspectives with strict policy enforcement.
- **Bounded Self-Correction Engine (Phase 5)**: Ingests targeted review defects and JQube independent verification feedback to formulate targeted re-generations with oscillation and loop detection.
- **Hybrid Production Model Brain (Phase 6)**: Intelligent task-to-provider router supporting local Ollama (`qwen3.5:4b` bounded for 16 GB RAM) and Google Gemini cloud models with strict privacy (`AI_LOCAL_ONLY`), fallback management, and invocation provenance.
- **Durable Enterprise Persistence**: Transactional SQLAlchemy persistence layer supporting SQLite and PostgreSQL with composite idempotency, audit trails, and automatic workflow recovery.

---

## Architectural Overview

```mermaid
flowchart TD
    A["JQube Scanner Finding<br/>(Semgrep / Trivy / Gitleaks)"] --> B["API Authentication & Validation"]
    B --> C["Workspace Security Boundary Check"]
    C --> D["Repository Context Acquisition<br/>(AST / Symbols / Manifests)"]
    D --> E["Vulnerability Intelligence & Root Cause Analysis"]
    E --> F["Remediation Planning<br/>(Multi-File & Change Ordering)"]
    F --> G["Deterministic Plan Validation<br/>(Cycle Detection & Symbol Binding)"]
    G --> H["Multi-File Change Planner"]
    H --> I["AI Patch Generation Engine<br/>(Ollama / Gemini / Heuristic)"]
    I --> J["Deterministic Patch Validation<br/>(Syntax & Security Anti-Patterns)"]
    J --> K["Independent 5-Perspective Review<br/>(Security, Functional, Compatibility, Quality, Test)"]
    K --> L{"Review Decision"}
    L -- "REQUIRES_CHANGES" --> M["Bounded Self-Correction Loop<br/>(Targeted Re-synthesis)"]
    M --> I
    L -- "APPROVED" --> N["Patch Artifact & Review Report"]
    N --> O["JQube Independent Verification<br/>(Semgrep / Build / Test)"]
    O --> P["Verification Feedback Webhook"]
    P --> Q["Remediation Controller & Durable DB"]
```

---

## Quick Start

### 1. Requirements
- Python 3.12+
- Optional: Ollama (with `qwen3.5:4b`) or Google Gemini API Key

### 2. Setup Virtual Environment
```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

pip install -r requirements.txt
```

### 3. Configure Environment
```bash
cp .env.example .env
# Edit .env to customize AI providers, database URL, and workspace boundaries
```

### 4. Run the Service
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive API documentation will be available at [http://localhost:8000/docs](http://localhost:8000/docs).

### 5. Execute Test Suite
```bash
pytest --tb=short
```

---

## Detailed Documentation Directory

Comprehensive documentation is provided in the [`docs/`](./docs) folder:

| Document | Description |
|---|---|
| [ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Complete component map, boundary separation, and system architecture. |
| [WORKFLOW.md](./docs/WORKFLOW.md) | Stage-by-stage lifecycle, state transitions, and coordination logic. |
| [API_DOCUMENTATION.md](./docs/API_DOCUMENTATION.md) | REST API contract, request/response schemas, and example payloads. |
| [PROVIDERS.md](./docs/PROVIDERS.md) | Ollama, Gemini, and Heuristic configuration, routing table, and hardware budgeting. |
| [SECURITY.md](./docs/SECURITY.md) | Security controls, AST validation, path traversal defense, and anti-patterns. |
| [DATABASE.md](./docs/DATABASE.md) | SQLAlchemy models, migration strategy, audit logging, and composite idempotency. |
| [TESTING.md](./docs/TESTING.md) | Test suite breakdown, coverage, mocking strategies, and verification evidence. |
| [DEPLOYMENT.md](./docs/DEPLOYMENT.md) | Docker, Docker Compose, Kubernetes, and production operations guide. |
| [INTEGRATION_WITH_JQUBE.md](./docs/INTEGRATION_WITH_JQUBE.md) | End-to-end integration contracts between JQUBE-server, scanner, and R-Agent. |

---

## License

Apache License 2.0. See [LICENSE](./LICENSE) for details.

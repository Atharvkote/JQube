# Installation & Setup Guide

This guide covers all supported ways to install, configure, and verify **JQube R-Agent** locally, with Docker Compose, and with local (Ollama) or cloud (Google Gemini) AI providers.


## Table of Contents

1. [Prerequisites & System Requirements](#1-prerequisites--system-requirements)
2. [Option A: Local Python Virtual Environment Setup](#2-option-a-local-python-virtual-environment-setup)
3. [Option B: Docker & Docker Compose Setup](#3-option-b-docker--docker-compose-setup)
4. [Environment Configuration Reference](#4-environment-configuration-reference)
5. [AI Provider Setup (Ollama, Gemini & Heuristic Mode)](#5-ai-provider-setup-ollama-gemini--heuristic-mode)
6. [Database Setup (SQLite vs. PostgreSQL)](#6-database-setup-sqlite-vs-postgresql)
7. [Verifying Your Installation](#7-verifying-your-installation)
8. [Troubleshooting](#8-troubleshooting)


## 1. Prerequisites & System Requirements

### Minimum / Recommended Runtime
- **Python**: `3.12+` (container image uses `python:3.12-slim-bookworm`)
- **Git**: Installed and available in `PATH` (used for repository commit SHA inspection)
- **RAM**:
  - **Without local LLM** (Gemini cloud or Heuristic mode): 2 GB+ RAM
  - **With local Ollama (`qwen3.5:4b`)**: 16 GB host RAM recommended (configured with `OLLAMA_CONTEXT_LENGTH=8192` and `OLLAMA_MAX_CONCURRENT_REQUESTS=1` to avoid OOM/thrashing)
- **Optional Services**:
  - [Ollama](https://ollama.com/) (`http://localhost:11434`) for local inference
  - Google Gemini API Key (`GEMINI_API_KEY`) for cloud threat analysis and review
  - PostgreSQL 16+ for multi-worker production persistence (SQLite is the zero-dependency default)
  - Docker & Docker Compose v2 for containerized deployment

### Core Python Dependencies (`ragent/requirements.txt`)
- Web & API: `fastapi>=0.110.0`, `uvicorn>=0.28.0`, `pydantic>=2.12.0`, `httpx>=0.27.0`, `python-dotenv>=1.0.0`
- AI & Resilience: `google-genai>=2.0.0`, `tenacity>=8.2.0`
- Persistence: `sqlalchemy>=2.0.0`, `psycopg[binary]>=3.1.0`, `psycopg2-binary>=2.9.9`, `asyncpg>=0.29.0`
- Context & Parsing: `wcmatch>=8.5.0`, `PyYAML>=6.0.0`
- Testing: `pytest>=8.0.0`, `pytest-asyncio>=0.23.0`


## 2. Option A: Local Python Virtual Environment Setup

All Python service commands run from inside the `ragent/` directory.

### Windows (PowerShell)

```powershell
cd ragent

# 1. Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Upgrade pip and install dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# 3. Create environment file from template
Copy-Item .env.example .env
```

Edit `ragent\.env` as needed (for example, set `ALLOWED_WORKSPACE_ROOT` to the parent directory of repositories you want R-Agent to inspect, such as `C:/Project`).

```powershell
# 4. Start the FastAPI server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Linux / macOS (bash / zsh)

```bash
cd ragent

# 1. Create and activate virtual environment
python3.12 -m venv .venv
source .venv/bin/activate

# 2. Upgrade pip and install dependencies
python -m pip install --upgrade pip
pip install -r requirements.txt

# 3. Create environment file from template
cp .env.example .env
```

Edit `ragent/.env` and set `ALLOWED_WORKSPACE_ROOT` (e.g., `/home/user/projects` or `/app/workspace`).

```bash
# 4. Start the FastAPI server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

> **Note:** On startup, FastAPI's `lifespan` handler (`ragent/app/main.py`) automatically runs `init_db()` to create all SQLAlchemy tables in the configured database.


## 3. Option B: Docker & Docker Compose Setup

The repository includes a multi-stage `ragent/Dockerfile` (runs as unprivileged user `ragent` UID `10001` with 2 Uvicorn workers) and `ragent/docker-compose.yml` provisioning three networked services on `jqube-network`:

| Service | Container Name | Image / Build | Exposed Ports | Persistent Volumes |
|---|---|---|---|---|
| `ragent` | `jqube-ragent` | Built from `ragent/Dockerfile` | `8000:8000` | `ragent_data:/app/data`, `ragent_workspace:/app/workspace` |
| `postgres` | `jqube-ragent-db` | `postgres:16-alpine` | `5433:5432` | `postgres_data:/var/lib/postgresql/data` |
| `ollama` | `jqube-ollama` | `ollama/ollama:latest` | `11434:11434` | `ollama_models:/root/.ollama` |

### Launch the Full Stack

```bash
cd ragent

# Build and start ragent, postgres, and ollama in detached mode
docker compose up -d --build

# Pull the configured local LLM inside the Ollama container
docker exec -it jqube-ollama ollama pull qwen3.5:4b

# Follow R-Agent logs
docker compose logs -f ragent
```

### Stopping & Cleaning Up

```bash
cd ragent
docker compose down          # Stop containers, keep named volumes
# docker compose down -v     # Stop containers AND delete database/model volumes
```

> **Workspace Mounting in Docker:** If R-Agent needs to read repositories from your host machine inside Docker, bind-mount them into `/app/workspace/sources` (or `/app/workspace`) in `ragent/docker-compose.yml` and ensure `ALLOWED_WORKSPACE_ROOT=/app/workspace` matches.


## 4. Environment Configuration Reference

Copy `ragent/.env.example` to `ragent/.env`. Note that `ragent/app/config.py` loads `.env` via `python-dotenv` at import time.

### Server, Security & Workspace Boundaries

| Variable | `.env.example` Value | `config.py` Code Fallback | Purpose |
|---|---|---|---|
| `RAGENT_HOST` | `0.0.0.0` | `0.0.0.0` | Bind address for Uvicorn |
| `RAGENT_PORT` | `8000` | `8000` | HTTP listening port |
| `ALLOWED_WORKSPACE_ROOT` | `/app/workspace` | `C:/Project` | Primary authorized root directory added to `allowed_workspace_roots` |
| `RAGENT_API_KEY` | *(empty)* | `None` | Shared secret for `X-API-Key` / `Authorization: Bearer`. Empty = permissive mode |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000,...` | `3000,5173,8080,8081` | Comma-separated allowed CORS origins |
| `MAX_REQUEST_SIZE_BYTES` | `10485760` | `10485760` (10 MB) | Maximum accepted request payload size |
| `JQUBE_SERVER_URL` | `http://localhost:8081` | `http://localhost:8081` | Base URL for `JQUBE-server` callbacks |

> **Built-in Allowed Workspace Roots:** In addition to `ALLOWED_WORKSPACE_ROOT`, `ragent/app/config.py` includes `C:/Project/JQube-workspaces/sources`, `C:/Project/JQube-workspaces`, `/app/workspace/sources`, `/tmp`, `C:/tmp`, the OS temp directory (`TEMP`/`TMP`), and the `JQube-agent` repository parent directory.

### AI Provider Governance & Models

| Variable | `.env.example` Value | `config.py` Code Fallback | Purpose |
|---|---|---|---|
| `AI_DEFAULT_PROVIDER` | `ollama` | `ollama` | Default provider (`ollama`, `gemini`, `heuristic` / `expert-heuristics`) |
| `AI_PROVIDER` | `ollama` | `ollama` | Legacy/alias default provider |
| `AI_LOCAL_ONLY` | `false` | `false` | When `true`, blocks all outbound cloud API calls (Gemini disabled) |
| `AI_ENABLE_FALLBACK` | `true` | `true` | Enables automatic provider failover on error/unavailability |
| `AI_FALLBACK_PROVIDER` | `gemini` | `gemini` | Secondary provider when primary fails |
| `AI_MAX_RETRIES` | `2` | `2` | Maximum provider retry attempts |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | `http://localhost:11434` | Ollama HTTP API endpoint |
| `OLLAMA_DEFAULT_MODEL` | `qwen3.5:4b` | `qwen2.5-coder:7b` | Default Ollama model tag (see note below) |
| `OLLAMA_CONTEXT_LENGTH` | `8192` | `8192` | Prompt/context window size (capped at `16384` in provider) |
| `OLLAMA_MAX_CONCURRENT_REQUESTS` | `1` | `1` | `asyncio.Semaphore` concurrency bound |
| `OLLAMA_TIMEOUT_SECONDS` | `180` | `180` | Inference read timeout in seconds |
| `OLLAMA_CONNECT_TIMEOUT_SECONDS` | `10` | `10` | TCP connection timeout to Ollama |
| `OLLAMA_KEEP_ALIVE` | `5m` | `5m` | How long Ollama keeps weights loaded in RAM |
| `OLLAMA_CODE_MODEL` | *(unset)* | `None` | Optional dedicated Ollama model for code generation/correction |
| `OLLAMA_REVIEW_MODEL` | *(unset)* | `None` | Optional dedicated Ollama model for reviews |
| `OLLAMA_ANALYSIS_MODEL` | *(unset)* | `None` | Optional dedicated Ollama model for analysis fallback |
| `GEMINI_API_KEY` | `your_gemini_api_key_here` | `None` | Google GenAI API key |
| `GEMINI_MODEL` | `gemini-3.5-flash` | `gemini-3.5-flash` | Gemini model identifier |
| `GEMINI_TIMEOUT_SECONDS` | `30` | `30` | Gemini request timeout |
| `GEMINI_MAX_RETRIES` | `3` | `3` | Gemini retry limit |

> **Important Note on `OLLAMA_DEFAULT_MODEL`:** `.env.example` sets `OLLAMA_DEFAULT_MODEL=qwen3.5:4b`, while the fallback inside `ragent/app/config.py` is `qwen2.5-coder:7b`. Make sure your `.env` matches the model you actually pulled in Ollama (`ollama list`)—and note that the automated routing/Ollama tests expect `qwen3.5:4b`.

### Task-Specific Routing Overrides (Optional)

| Variable | Default in `config.py` | Task Type |
|---|---|---|
| `AI_REPOSITORY_PROVIDER` | `ollama` | `REPOSITORY_ANALYSIS` |
| `AI_REMEDIATION_PLANNING_PROVIDER` | `ollama` | `REMEDIATION_PLANNING` |
| `AI_GENERATION_PROVIDER` | `ollama` | `CODE_GENERATION` |
| `AI_CORRECTION_PROVIDER` | `ollama` | `PATCH_CORRECTION` |
| `AI_SECURITY_ANALYSIS_PROVIDER` | `gemini` | `SECURITY_ANALYSIS` |
| `AI_SECURITY_REVIEW_PROVIDER` | `gemini` | `SECURITY_REVIEW` |
| `AI_FUNCTIONAL_REVIEW_PROVIDER` | `gemini` | `FUNCTIONAL_REVIEW` |
| `AI_COMPATIBILITY_REVIEW_PROVIDER` | `ollama` | `COMPATIBILITY_REVIEW` |
| `AI_CODE_QUALITY_REVIEW_PROVIDER` | `ollama` | `CODE_QUALITY_REVIEW` |
| `AI_TEST_QUALITY_REVIEW_PROVIDER` | `gemini` | `TEST_QUALITY_REVIEW` |
| `AI_VERIFICATION_FEEDBACK_PROVIDER` | `ollama` | `VERIFICATION_FEEDBACK_ANALYSIS` |

### Database & Context Safeguards

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `sqlite:///./ragent.db` | SQLAlchemy connection string |
| `DATABASE_ECHO` | `false` | Echo SQL statements to logs when `true` |
| `WORKFLOW_RETENTION_DAYS` | `30` | Age threshold for `cleanup_expired_workflows` |
| `CONTEXT_MAX_FILES` | `2000` | Maximum indexed files per repository |
| `CONTEXT_MAX_FILE_SIZE_BYTES` | `512000` (500 KB) | Per-file indexing size cap |
| `CONTEXT_MAX_DEPTH` | `15` | Maximum directory traversal depth |
| `CONTEXT_MAX_TOTAL_BYTES` | `52428800` (50 MB) | Total repository indexing byte cap |
| `CONTEXT_DEFAULT_TOKEN_BUDGET` | `8000` | Default token budget for vulnerability context retrieval |
| `CONTEXT_CACHE_TTL_SECONDS` | `3600` | Snapshot cache lifetime in seconds |


## 5. AI Provider Setup (Ollama, Gemini & Heuristic Mode)

### Local Mode with Ollama (Recommended for Privacy / Air-Gapped Hosts)
1. Install Ollama from [https://ollama.com](https://ollama.com) and start the daemon (`ollama serve`, listening on `http://localhost:11434`).
2. Pull the local coding model:
   ```bash
   ollama pull qwen3.5:4b
   # Or if using the config.py fallback:
   # ollama pull qwen2.5-coder:7b
   ```
3. In `ragent/.env`:
   - Set `OLLAMA_DEFAULT_MODEL=qwen3.5:4b` (matching the tag you pulled).
   - For strict zero-egress privacy, set `AI_LOCAL_ONLY=true`. All tasks normally routed to Gemini automatically stay on Ollama.

### Hybrid Mode (Ollama + Google Gemini)
1. Obtain a Gemini API key from Google AI Studio.
2. In `ragent/.env`, set:
   ```dotenv
   AI_LOCAL_ONLY=false
   AI_ENABLE_FALLBACK=true
   GEMINI_API_KEY=<your-real-key>
   GEMINI_MODEL=gemini-3.5-flash
   ```
3. Do **not** leave the placeholder `GEMINI_API_KEY=your_gemini_api_key_here` if you want clean fallback without invalid-key warnings; leave it blank or comment it out when running offline.

### Offline / Deterministic Heuristic Mode
If neither Ollama nor Gemini is running, R-Agent falls back to `HeuristicAIProvider` (deterministic AST & dependency remediation rules) when `AI_ENABLE_FALLBACK=true` or when `AI_DEFAULT_PROVIDER=heuristic`.


## 6. Database Setup (SQLite vs. PostgreSQL)

### SQLite (Default for Local Development)
No setup required. When `DATABASE_URL=sqlite:///./ragent.db`, `init_db()` creates `ragent/ragent.db` automatically on startup with `check_same_thread=False`.

### PostgreSQL (Recommended for Multi-Worker Production)
1. Provision a PostgreSQL database (or use the `postgres` service in `ragent/docker-compose.yml`).
2. Configure `DATABASE_URL` in `ragent/.env`:
   ```dotenv
   DATABASE_URL=postgresql://ragent_user:ragent_password@localhost:5433/ragent_db
   ```
   *(Port `5433` maps to container port `5432` in `ragent/docker-compose.yml`.)*
3. Start the application; `init_db()` creates the 6 tables (`workflows`, `workflow_stages`, `patch_artifacts`, `review_results`, `verification_feedbacks`, `audit_events`).


## 7. Verifying Your Installation

Once Uvicorn or Docker Compose is running on port `8000`:

1. **Public Health Probe**:
   ```bash
   curl http://localhost:8000/health
   ```
   Expected response includes `"status": "healthy"`, `"service": "ragent"`, and `"active_provider"`.

2. **Interactive API Docs**:
   Open [http://localhost:8000/docs](http://localhost:8000/docs) in your browser.

3. **Provider & Quota Diagnostics**:
   *(Pass `-H "X-API-Key: <key>"` if `RAGENT_API_KEY` is set.)*
   ```bash
   curl http://localhost:8000/api/v1/providers
   curl http://localhost:8000/api/v1/providers/health
   curl http://localhost:8000/api/v1/providers/routing
   curl http://localhost:8000/api/v1/providers/quota
   ```

4. **Run the Offline Automated Test Suite**:
   See [TESTING.md](./TESTING.md) for full instructions.


## 8. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `SecurityError: Workspace path '...' is outside authorized workspace boundaries.` | Target repo path is not inside `settings.allowed_workspace_roots` | Set `ALLOWED_WORKSPACE_ROOT` in `ragent/.env` to the parent directory of your repositories and restart the server. |
| `401 Unauthorized` on `/api/v1/...` | `RAGENT_API_KEY` is configured in `.env` | Send `X-API-Key: <key>` or `Authorization: Bearer <key>` header. Leave `RAGENT_API_KEY=` empty for local dev. |
| Ollama requests time out (`180s`) or high RAM pressure | Larger model or concurrent requests on 16 GB host | Ensure `OLLAMA_DEFAULT_MODEL=qwen3.5:4b`, `OLLAMA_CONTEXT_LENGTH=8192`, and `OLLAMA_MAX_CONCURRENT_REQUESTS=1`. |
| `Model '...' not found in local Ollama repository` | Tag mismatch between `.env` and `ollama list` | Run `ollama pull <model>` or update `OLLAMA_DEFAULT_MODEL` in `ragent/.env`. |
| `sqlite3.OperationalError: database is locked` | Concurrent multi-worker writes to SQLite | Switch `DATABASE_URL` to PostgreSQL (or run single worker `--workers 1` in local dev). |
| Gemini provider reports `EXHAUSTED` / `429` | Free-tier quota circuit breaker tripped (`GEMINI_QUOTA_STATE`) | Wait for quota reset, switch to local Ollama (`AI_LOCAL_ONLY=true`), or restart the worker after quota renewal. |

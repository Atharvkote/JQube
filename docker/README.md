# JQube Platform — Docker Deployment Guide

This directory contains the Docker Compose deployment configuration for the JQube DevSecOps platform.

The deployment consists of **8 interconnected services**, organized into two logical groups:

- **Infrastructure Dependencies:** PostgreSQL, Redis, RabbitMQ and Ollama.
- **Application Services:** JQube Server, JQube Scanner, R-Agent and JQube Client.

This separation allows infrastructure and application services to be deployed, managed, restarted and updated independently.

## Directory Structure

```text
docker/
├── deps.compose.yml       # Infrastructure dependencies
├── app.compose.yml        # JQube application services
├── .env                   # Environment configuration
├── .env.example           # Environment variable template
├── postgres-init/         # PostgreSQL initialization scripts
└── README.md              # Deployment documentation
```

## Services Included

### Infrastructure Dependencies

| Service | Container | Port | Purpose |
|---|---|---|---|
| PostgreSQL 16 | jqube-postgres | 5432 | Primary database for JQube and R-Agent |
| Redis 7 | jqube-redis | 6379 | Distributed caching and session management |
| RabbitMQ 4 | jqube-rabbitmq | 5672, 15672 | Asynchronous messaging and task processing |
| Ollama | jqube-ollama | 11434 | Locally hosted LLM inference engine |

### Application Services

| Service | Container | Port | Purpose |
|---|---|---|---|
| JQube Server | jqube-server | 8081 | Spring Boot backend API and orchestration engine |
| JQube Scanner | jqube-scanner | 8082 | Security scanning using Semgrep, Trivy and Gitleaks |
| R-Agent | jqube-ragent | 8000 | AI remediation, patch generation and review |
| JQube Client | jqube-client | 5173 | React / TypeScript frontend dashboard |

## Prerequisites

Before deploying the platform, ensure the following are installed:

- Docker Desktop
- Docker Compose v2
- Git (if cloning the repositories)
- Sufficient system resources for the application services and local LLM inference

## Environment Configuration

Create a `.env` file using `.env.example` as a reference.

Configure the required credentials and application settings:

- PostgreSQL credentials
- RabbitMQ credentials
- JWT signing secret
- AES encryption key
- Internal API authentication tokens
- Gemini API credentials (if using Gemini)
- GitHub OAuth credentials (if GitHub integration is enabled)

**Important:** Never commit `.env` files containing actual secrets to version control.

## Quick Start

Run commands from:

```text
C:\Project\JQUBE-server\docker\
```

### Option 1: Start the Entire Platform

Start infrastructure and application services separately:

**Step 1 — Start dependencies**

```bash
docker compose -p jqube -f deps.compose.yml up -d
```

**Step 2 — Verify dependency health**

```bash
docker compose -p jqube -f deps.compose.yml ps
```

**Step 3 — Build and start application services**

```bash
docker compose -p jqube -f app.compose.yml up -d --build
```

**Step 4 — Verify all application containers**

```bash
docker compose -p jqube -f app.compose.yml ps
```

### Option 2: Start Everything with One Command

If a unified `compose.yml` is maintained, the entire platform can be started using:

```bash
docker compose up -d --build
```

The unified configuration must include both infrastructure and application services.

## Validate Configuration

Validate infrastructure configuration:

```bash
docker compose -p jqube -f deps.compose.yml config
```

Validate application configuration:

```bash
docker compose -p jqube -f app.compose.yml config
```

## PostgreSQL Database Initialization

PostgreSQL manages two application databases:

- `jqube_db` — JQube Server database.
- `ragent_db` — R-Agent database.

The initialization script is located inside:

```text
postgres-init/
```

Example initialization script:

**`postgres-init/01-create-ragent-db.sh`**

```bash
#!/bin/bash
set -e

# Automatically create ragent_db if it does not already exist.
psql -v ON_ERROR_STOP=1 \
    --username "$POSTGRES_USER" \
    --dbname "$POSTGRES_DB" <<-EOSQL

    SELECT 'CREATE DATABASE ragent_db'
    WHERE NOT EXISTS (
        SELECT FROM pg_database
        WHERE datname = 'ragent_db'
    )\gexec

    GRANT ALL PRIVILEGES ON DATABASE ragent_db TO "$POSTGRES_USER";

EOSQL
```

PostgreSQL initialization scripts execute automatically when the database volume is initialized for the first time.

**Note:** Changes to initialization scripts do not automatically apply to an existing PostgreSQL data volume. Existing databases must be migrated or updated separately.

## View Status & Logs

### Check Infrastructure Status

```bash
docker compose -p jqube -f deps.compose.yml ps
```

### Check Application Status

```bash
docker compose -p jqube -f app.compose.yml ps
```

### View Live Infrastructure Logs

```bash
docker compose -p jqube -f deps.compose.yml logs -f
```

### View Live Application Logs

```bash
docker compose -p jqube -f app.compose.yml logs -f
```

### View Specific Service Logs

```bash
docker compose -p jqube -f app.compose.yml logs -f server

docker compose -p jqube -f app.compose.yml logs -f scanner

docker compose -p jqube -f app.compose.yml logs -f ragent

docker compose -p jqube -f app.compose.yml logs -f client
```

## Rebuild & Restart Services

Rebuild all application services:

```bash
docker compose -p jqube -f app.compose.yml up -d --build
```

Rebuild a specific service:

```bash
docker compose -p jqube -f app.compose.yml up -d --build server
```

Restart a specific service:

```bash
docker compose -p jqube -f app.compose.yml restart server
```

Pull updated infrastructure images:

```bash
docker compose -p jqube -f deps.compose.yml pull
```

## Stop Platform

### Stop Application Services

```bash
docker compose -p jqube -f app.compose.yml down
```

### Stop Infrastructure Dependencies

```bash
docker compose -p jqube -f deps.compose.yml down
```

### Stop the Entire Platform

Stop applications first, then dependencies:

```bash
docker compose -p jqube -f app.compose.yml down

docker compose -p jqube -f deps.compose.yml down
```

**Important:** These commands preserve named volumes and persistent database data.

To remove volumes as well, use `down -v` with caution. This permanently deletes the associated persistent data.

## Persistent Storage

The deployment uses Docker named volumes to preserve application data.

| Volume | Purpose |
|---|---|
| postgres_data | PostgreSQL databases |
| redis_data | Redis persistence |
| rabbitmq_data | RabbitMQ broker data |
| ollama_data | Downloaded LLM models |
| ragent_data | R-Agent application data |
| shared_workspaces | Shared scanner and R-Agent workspaces |

These volumes should be preserved during normal application updates and redeployments.

## Internal Network Architecture

All eight services communicate through the shared Docker bridge network:

```text
                  JQube Network
                        |
        +---------------+---------------+
        |               |               |
    PostgreSQL        Redis          RabbitMQ
        |               |               |
        +---------------+---------------+
                        |
                 JQube Server
                        |
             +----------+----------+
             |                     |
          Scanner                R-Agent
                                   |
                                Ollama
             |
          JQube Client
```

Container-to-container communication uses Docker service names and internal container ports rather than host-mapped ports.

## Application Endpoints

| Component | Local URL |
|---|---|
| JQube Client | http://localhost:5173 |
| JQube Server API | http://localhost:8081 |
| JQube Server Health | http://localhost:8081/health |
| Scanner | http://localhost:8082 |
| R-Agent | http://localhost:8000 |
| R-Agent Health | http://localhost:8000/health |
| RabbitMQ Management | http://localhost:15672 |
| Ollama API | http://localhost:11434 |

## Important Deployment Notes

1. Start infrastructure dependencies before application services.
2. Ensure PostgreSQL, Redis and RabbitMQ pass their health checks before starting dependent applications.
3. Ensure the required Ollama model is downloaded before using local LLM inference.
4. Keep the Docker socket accessible only to trusted scanner components.
5. Keep all secrets inside environment configuration or a dedicated secrets manager.
6. Use the same Compose project name (`jqube`) when managing both Compose files.
7. Ensure both Compose files reference the same external Docker network and named volumes where required.
8. Configure database initialization and schema migrations independently.


# R-Agent Production Deployment & Operations Guide

## 1. Deployment Models

### 1.1 Docker Compose (Recommended for Staging & Single-Host DevSecOps)
The repository includes a ready-to-run multi-container setup in `docker-compose.yml`:
- `ragent`: FastAPI application container running on port 8000.
- `postgres`: PostgreSQL 16 container for persistent workflow and audit storage.
- `ollama`: Official Ollama container for local model inference.

```bash
# Start all services in the background
docker-compose up -d

# Check service logs
docker-compose logs -f ragent
```

### 1.2 Kubernetes (Production Cluster)
For Kubernetes environments, deploy R-Agent as a `Deployment` paired with a managed PostgreSQL instance (e.g. AWS RDS or Cloud SQL):
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: jqube-ragent
spec:
  replicas: 2
  selector:
    matchLabels:
      app: jqube-ragent
  template:
    metadata:
      labels:
        app: jqube-ragent
    spec:
      containers:
      - name: ragent
        image: your-registry/jqube-ragent:latest
        ports:
        - containerPort: 8000
        envFrom:
        - configMapRef:
            name: ragent-config
        - secretRef:
            name: ragent-secrets
        resources:
          requests:
            cpu: "500m"
            memory: "1Gi"
          limits:
            cpu: "2000m"
            memory: "4Gi"
        livenessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 15
          periodSeconds: 20
        readinessProbe:
          httpGet:
            path: /health
            port: 8000
          initialDelaySeconds: 10
          periodSeconds: 10
```

---

## 2. Configuration Reference

| Variable | Default | Purpose |
|---|---|---|
| `RAGENT_HOST` | `0.0.0.0` | Bind host IP address |
| `RAGENT_PORT` | `8000` | HTTP port |
| `ALLOWED_WORKSPACE_ROOT` | `C:/Project` | Authorized filesystem directory for target repositories |
| `RAGENT_API_KEY` | `None` | Shared secret for API key authentication |
| `DATABASE_URL` | `sqlite:///./ragent.db` | Connection string for SQLite or PostgreSQL |
| `AI_DEFAULT_PROVIDER` | `ollama` | Default inference provider (`ollama` or `gemini`) |
| `AI_LOCAL_ONLY` | `false` | When `true`, completely blocks all outbound cloud API calls |
| `AI_ENABLE_FALLBACK` | `true` | Enables automatic failover if primary provider fails |
| `OLLAMA_BASE_URL` | `http://localhost:11434`| Local Ollama HTTP daemon endpoint |
| `OLLAMA_DEFAULT_MODEL` | `qwen3.5:4b` | Default local LLM target |
| `OLLAMA_MAX_CONCURRENT_REQUESTS` | `1` | Strictly enforces single-threaded local inference |
| `GEMINI_API_KEY` | `None` | Google GenAI API key for cloud reasoning |
| `GEMINI_MODEL` | `gemini-3.5-flash` | Gemini model target |
| `WORKFLOW_RETENTION_DAYS` | `30` | Automatic database pruning period |

---

## 3. Operational Troubleshooting

### 3.1 Ollama Out-of-Memory or Unresponsive
- **Symptom**: Requests time out after 180 seconds; Ollama daemon CPU spikes to 100%.
- **Resolution**: Verify that `OLLAMA_MAX_CONCURRENT_REQUESTS=1` is configured. Check available RAM using `free -m` (Linux) or Task Manager (Windows). Ensure `qwen3.5:4b` is used rather than larger 7B/14B models on 16 GB machines.

### 3.2 Workspace Security Boundary Errors
- **Symptom**: `SecurityError: Workspace path '...' is outside authorized workspace boundaries.`
- **Resolution**: Add the target repository root to `ALLOWED_WORKSPACE_ROOT` in `.env`.

### 3.3 Database Locked in SQLite
- **Symptom**: `sqlite3.OperationalError: database is locked`.
- **Resolution**: SQLite in multi-threaded environments may lock under heavy concurrency. Switch to PostgreSQL by setting `DATABASE_URL=postgresql://user:pass@host:5432/ragent_db`.

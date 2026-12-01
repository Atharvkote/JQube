# Stage 1: Build & Dependency Wheel Cache
FROM python:3.12-slim-bookworm AS builder

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip wheel --no-cache-dir --wheel-dir /build/wheels -r requirements.txt

# Stage 2: Minimal Production Runtime
FROM python:3.12-slim-bookworm AS runner

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    RAGENT_HOST=0.0.0.0 \
    RAGENT_PORT=8000 \
    PATH="/home/ragent/.local/bin:$PATH"

# Create unprivileged system group and user
RUN groupadd -g 10001 ragent && \
    useradd -u 10001 -g ragent -m -s /bin/bash ragent

WORKDIR /app

# Install wheels from builder
COPY --from=builder /build/wheels /wheels
COPY --from=builder /build/requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir --find-links=/wheels -r requirements.txt && \
    rm -rf /wheels

# Copy application source
COPY --chown=ragent:ragent app/ /app/app/
COPY --chown=ragent:ragent .env.example /app/.env.example

# Create workspace and data directory with proper ownership
RUN mkdir -p /app/workspace /app/data && \
    chown -R ragent:ragent /app

USER ragent

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]

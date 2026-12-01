import logging
import time
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Response, Depends
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .database.connection import init_db
from .security.auth import verify_api_key
from .routers import health, analysis, remediation, context, workflow, providers, campaign

logger = logging.getLogger("ragent")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: initialize database schema
    try:
        init_db()
        logger.info("R-Agent durable database initialized.")
    except Exception as e:
        logger.error(f"Error initializing database schema on startup: {e}")
    yield
    logger.info("R-Agent shutting down cleanly.")

app = FastAPI(
    title="JQube R-Agent",
    description="AI Security Reporting, Vulnerability Intelligence, Patch Generation, and Evidence Gate Verification Service",
    version="1.0.0",
    lifespan=lifespan
)

# Correlation ID and Timing Middleware
@app.middleware("http")
async def correlation_and_timing_middleware(request: Request, call_next):
    corr_id = request.headers.get("X-Correlation-ID") or f"corr-{uuid.uuid4().hex[:12]}"
    request.state.correlation_id = corr_id
    start_time = time.time()
    
    response: Response = await call_next(request)
    
    duration_ms = round((time.time() - start_time) * 1000, 2)
    response.headers["X-Correlation-ID"] = corr_id
    response.headers["X-Response-Time-MS"] = str(duration_ms)
    return response

# CORS Hardening: Disallow wildcard origin with credentials
allow_creds = False if "*" in settings.cors_allowed_origins else True
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_allowed_origins,
    allow_credentials=allow_creds,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
)

# Public endpoints (monitoring & health probes)
app.include_router(health.router)

# Protected API endpoints with API key enforcement
auth_dep = [Depends(verify_api_key)]
app.include_router(analysis.router, dependencies=auth_dep)
app.include_router(remediation.router, dependencies=auth_dep)
app.include_router(context.router, dependencies=auth_dep)
app.include_router(workflow.router, dependencies=auth_dep)
app.include_router(providers.router, dependencies=auth_dep)
app.include_router(campaign.router, dependencies=auth_dep)
app.include_router(campaign.repo_router, dependencies=auth_dep)

@app.get("/")
async def root():
    return {
        "service": "JQube R-Agent",
        "description": "AI Security Analysis & Remediation Engine",
        "status": "online",
        "version": "1.0.0",
        "docs": "/docs"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.host, port=settings.port, reload=True)

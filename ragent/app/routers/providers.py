from typing import Dict, Any, List
from fastapi import APIRouter, HTTPException
from ..config import settings
from ..agents.providers.provider_models import (
    ProviderOverviewResponse,
    RoutingTableResponse,
    ProviderHealthInfo,
    ModelRouteConfig
)
from ..agents.providers.provider_registry import ProviderRegistry
from ..agents.providers.provider_router import ProviderRouter

router = APIRouter(prefix="/api/v1/providers", tags=["Model Provider Governance & Routing"])

@router.get("", response_model=ProviderOverviewResponse)
async def get_providers_overview():
    """
    Returns configured model providers, default provider, fallback status,
    local-only privacy enforcement status, and provider health.
    """
    try:
        return await ProviderRegistry.get_overview()
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving provider overview: {str(e)}"
        )

@router.get("/health", response_model=Dict[str, ProviderHealthInfo])
async def get_providers_health():
    """
    Detailed health and connectivity check across local Ollama and configured cloud providers.
    Does NOT invoke expensive model inference.
    """
    try:
        return await ProviderRegistry.health_check_all()
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error running provider health probes: {str(e)}"
        )

@router.get("/models")
async def get_available_models():
    """
    Returns available local models in Ollama and configured cloud model targets.
    Masks all API keys and credentials.
    """
    try:
        health_info = await ProviderRegistry.health_check_all()
        ollama_health = health_info.get("ollama")
        gemini_health = health_info.get("gemini")

        return {
            "local_only": settings.ai_local_only,
            "ollama": {
                "base_url": settings.ollama_base_url,
                "configured_default_model": settings.ollama_default_model,
                "context_length": settings.ollama_context_length,
                "max_concurrency": settings.ollama_max_concurrent_requests,
                "available_models": ollama_health.available_models if ollama_health else [],
                "is_available": ollama_health.is_available if ollama_health else False,
                "is_ready": ollama_health.is_ready if ollama_health else False
            },
            "gemini": {
                "configured_model": settings.gemini_model,
                "is_available": gemini_health.is_available if gemini_health else False,
                "is_ready": gemini_health.is_ready if gemini_health else False,
                "disabled_by_policy": settings.ai_local_only
            }
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving model catalog: {str(e)}"
        )

@router.get("/routing", response_model=RoutingTableResponse)
async def get_routing_configuration():
    """
    Returns the current active task-to-provider routing policy across all 11 task types.
    """
    try:
        routes = ProviderRouter.get_routing_table()
        return RoutingTableResponse(
            routes=routes,
            local_only=settings.ai_local_only,
            fallback_enabled=settings.ai_enable_fallback
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving routing table: {str(e)}"
        )

@router.get("/quota")
async def get_provider_quota_and_health():
    """
    Returns Gemini free-tier quota tracking, Ollama local daemon status, installed models,
    and the current active remediation engine.
    """
    try:
        from ..agents.providers.gemini_provider import GeminiAIProvider
        gemini_quota = GeminiAIProvider.get_quota_state()
        
        health_info = await ProviderRegistry.health_check_all()
        ollama_health = health_info.get("ollama")
        gemini_health = health_info.get("gemini")

        ollama_models = ollama_health.available_models if ollama_health else []
        ollama_online = ollama_health.is_available if ollama_health else False
        ollama_ready = ollama_health.is_ready if ollama_health else False

        gemini_exhausted = gemini_quota.get("is_exhausted", False)
        
        # Determine active engine
        if not gemini_exhausted and gemini_health and gemini_health.is_ready:
            active_engine = "Google Gemini Flash"
            active_reason = "Gemini cloud inference active."
        elif ollama_ready and len(ollama_models) > 0:
            active_engine = f"Local Ollama ({ollama_health.configured_model})"
            active_reason = "Local neural model inference active."
        else:
            active_engine = "Deterministic AST & Version Engine"
            active_reason = "Gemini daily quota reached (0/20) & Ollama has no installed models."

        return {
            "active_engine": active_engine,
            "active_reason": active_reason,
            "gemini": {
                "status": "EXHAUSTED" if gemini_exhausted else ("ACTIVE" if (gemini_health and gemini_health.is_ready) else "OFFLINE"),
                "configured_model": settings.gemini_model or "gemini-3.5-flash",
                "daily_limit": gemini_quota.get("daily_limit", 20),
                "remaining_requests": gemini_quota.get("remaining_requests", 0 if gemini_exhausted else 20),
                "retry_after": gemini_quota.get("retry_after"),
                "last_error": gemini_quota.get("last_error"),
                "is_available": gemini_health.is_available if gemini_health else False,
                "is_ready": (gemini_health.is_ready if gemini_health else False) and not gemini_exhausted
            },
            "ollama": {
                "status": "ONLINE" if ollama_online else "OFFLINE",
                "base_url": settings.ollama_base_url,
                "configured_model": settings.ollama_default_model or "qwen2.5-coder:7b",
                "is_available": ollama_online,
                "is_ready": ollama_ready,
                "installed_models": ollama_models,
                "hint": "Run 'ollama pull qwen2.5-coder:7b' in terminal to enable local AI inference." if len(ollama_models) == 0 else "Local inference ready."
            },
            "heuristics": {
                "status": "ACTIVE",
                "name": "Deterministic AST & Dependency Engine",
                "description": "Zero-hallucination semantic patch engine for CVE version updates and defensive invariants."
            }
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error evaluating quota and health: {str(e)}"
        )

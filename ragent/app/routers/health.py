from fastapi import APIRouter
from ..config import settings
from ..agents.providers.factory import get_ai_provider

router = APIRouter(tags=["Health"])

@router.get("/health")
async def health_check():
    provider = get_ai_provider()
    return {
        "status": "healthy",
        "service": "ragent",
        "version": "1.0.0",
        "ai_provider": settings.ai_provider,
        "active_provider": provider.get_provider_name(),
        "gemini_configured": bool(settings.gemini_api_key),
        "gemini_model": settings.gemini_model,
        "openai_configured": bool(settings.openai_api_key),
        "anthropic_configured": bool(settings.anthropic_api_key)
    }

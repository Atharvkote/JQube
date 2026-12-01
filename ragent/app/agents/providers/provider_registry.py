import logging
from typing import Dict, Optional, Any
from ...config import settings
from .base import AIProvider
from .provider_models import ProviderType, ProviderHealthInfo, ProviderOverviewResponse
from .ollama_provider import OllamaAIProvider
from .gemini_provider import GeminiAIProvider
from .heuristic_provider import HeuristicAIProvider

logger = logging.getLogger("ragent.providers.registry")

class ProviderRegistry:
    """
    Centralized registry of model providers ensuring unified lifecycle,
    cached connectivity, and consistent singleton management.
    """

    _ollama_instance: Optional[OllamaAIProvider] = None
    _gemini_instance: Optional[GeminiAIProvider] = None
    _heuristic_instance: Optional[HeuristicAIProvider] = None
    _custom_providers: Dict[str, AIProvider] = {}

    @classmethod
    def get_provider(
        cls,
        provider_name: str | ProviderType,
        model: Optional[str] = None
    ) -> AIProvider:
        name_str = (provider_name.value if isinstance(provider_name, ProviderType) else str(provider_name)).lower().strip()

        if name_str in cls._custom_providers:
            return cls._custom_providers[name_str]

        # Enforce AI_LOCAL_ONLY policy
        if settings.ai_local_only and name_str in ("gemini", "google-gemini", "cloud"):
            logger.warning("Local-only mode is active. Gemini provider requested but blocked; returning local Ollama.")
            return cls.get_ollama_provider(model)

        if name_str in ("ollama", "local"):
            return cls.get_ollama_provider(model)
        elif name_str in ("gemini", "google-gemini", "cloud"):
            return cls.get_gemini_provider(model)
        elif name_str in ("heuristic", "heuristics", "mock", "deterministic"):
            return cls.get_heuristic_provider()

        # Default fallback resolution
        logger.info(f"Unknown provider '{provider_name}'; resolving via default provider '{settings.ai_default_provider}'.")
        if settings.ai_default_provider == "ollama":
            return cls.get_ollama_provider(model)
        return cls.get_gemini_provider(model)

    @classmethod
    def get_ollama_provider(cls, model: Optional[str] = None) -> OllamaAIProvider:
        target_model = model or settings.ollama_default_model or "qwen2.5-coder:7b"
        if cls._ollama_instance is None or (model and cls._ollama_instance.model_name != target_model):
            cls._ollama_instance = OllamaAIProvider(
                base_url=settings.ollama_base_url,
                model=target_model,
                context_length=settings.ollama_context_length,
                timeout=settings.ollama_timeout_seconds,
                connect_timeout=settings.ollama_connect_timeout_seconds
            )
        return cls._ollama_instance

    @classmethod
    def get_gemini_provider(cls, model: Optional[str] = None) -> GeminiAIProvider:
        target_model = model or settings.gemini_model or "gemini-3.5-flash"
        if cls._gemini_instance is None or (model and cls._gemini_instance.model_name != target_model):
            cls._gemini_instance = GeminiAIProvider(
                api_key=settings.gemini_api_key,
                model=target_model
            )
        return cls._gemini_instance

    @classmethod
    def get_heuristic_provider(cls) -> HeuristicAIProvider:
        if cls._heuristic_instance is None:
            cls._heuristic_instance = HeuristicAIProvider()
        return cls._heuristic_instance

    @classmethod
    def register_custom_provider(cls, name: str, provider: AIProvider) -> None:
        cls._custom_providers[name.lower()] = provider

    @classmethod
    async def health_check_all(cls) -> Dict[str, ProviderHealthInfo]:
        """
        Gathers health and readiness across all registered providers.
        """
        results = {}

        # 1. Ollama Health
        try:
            ollama = cls.get_ollama_provider()
            results["ollama"] = await ollama.health_check()
        except Exception as e:
            results["ollama"] = ProviderHealthInfo(
                provider_type=ProviderType.OLLAMA,
                provider_name="ollama",
                is_available=False,
                is_ready=False,
                last_error=f"Health probe failed: {e}"
            )

        # 2. Gemini Health
        try:
            gemini = cls.get_gemini_provider()
            results["gemini"] = await gemini.health_check()
        except Exception as e:
            results["gemini"] = ProviderHealthInfo(
                provider_type=ProviderType.GEMINI,
                provider_name="google-gemini",
                is_available=False,
                is_ready=False,
                last_error=f"Health probe failed: {e}"
            )

        # 3. Heuristic Health
        heuristic = cls.get_heuristic_provider()
        results["heuristic"] = await heuristic.health_check()

        return results

    @classmethod
    async def get_overview(cls) -> ProviderOverviewResponse:
        health_map = await cls.health_check_all()
        return ProviderOverviewResponse(
            default_provider=settings.ai_default_provider,
            fallback_provider=settings.ai_fallback_provider,
            fallback_enabled=settings.ai_enable_fallback,
            local_only=settings.ai_local_only,
            providers=health_map
        )

    @classmethod
    def reset(cls) -> None:
        """For testing purposes."""
        cls._ollama_instance = None
        cls._gemini_instance = None
        cls._heuristic_instance = None
        cls._custom_providers.clear()

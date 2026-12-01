import pytest
import httpx
from unittest.mock import AsyncMock, patch

from app.config import settings
from app.agents.providers.provider_models import (
    TaskType, ProviderType, RoutingContext, ModelRouteConfig
)
from app.agents.providers.provider_registry import ProviderRegistry
from app.agents.providers.provider_router import (
    ProviderRouter, LocalOnlyPolicyViolation, ProviderRoutingError
)
from app.agents.providers.ollama_provider import OllamaAIProvider
from app.agents.providers.gemini_provider import GeminiAIProvider
from app.agents.providers.heuristic_provider import HeuristicAIProvider

@pytest.fixture(autouse=True)
def reset_registry():
    ProviderRegistry.reset()
    orig_local_only = settings.ai_local_only
    orig_fallback = settings.ai_enable_fallback
    orig_default = settings.ai_default_provider
    yield
    settings.ai_local_only = orig_local_only
    settings.ai_enable_fallback = orig_fallback
    settings.ai_default_provider = orig_default
    ProviderRegistry.reset()

def test_default_task_routing_table():
    routes = ProviderRouter.get_routing_table()
    assert len(routes) == 11
    assert TaskType.CODE_GENERATION.value in routes
    assert TaskType.SECURITY_REVIEW.value in routes

    # Code generation routes to Ollama by default
    gen_route = routes[TaskType.CODE_GENERATION.value]
    assert gen_route.preferred_provider == ProviderType.OLLAMA
    assert gen_route.preferred_model == "qwen3.5:4b"

    # Security review routes to Gemini by default
    sec_route = routes[TaskType.SECURITY_REVIEW.value]
    assert sec_route.preferred_provider == ProviderType.GEMINI
    assert sec_route.fallback_provider == ProviderType.OLLAMA

def test_risk_adaptive_routing_simple_vs_critical():
    # Simple task -> prefers Ollama even for security analysis
    simple_ctx = RoutingContext(
        severity="LOW",
        vulnerability_category="CONFIG",
        affected_file_count=1,
        is_security_critical=False
    )
    simple_route = ProviderRouter.get_route_for_task(TaskType.SECURITY_ANALYSIS, simple_ctx)
    assert simple_route.preferred_provider == ProviderType.OLLAMA

    # Critical task -> escalates to Gemini if available
    crit_ctx = RoutingContext(
        severity="CRITICAL",
        vulnerability_category="java.sql.sqli",
        affected_file_count=3,
        has_cross_file_dependencies=True,
        is_security_critical=True
    )
    with patch.object(GeminiAIProvider, "is_available", return_value=True):
        crit_route = ProviderRouter.get_route_for_task(TaskType.CODE_GENERATION, crit_ctx)
        assert crit_route.preferred_provider == ProviderType.GEMINI

def test_local_only_mode_blocks_gemini():
    settings.ai_local_only = True

    # Check routing override: Gemini tasks become Ollama
    route = ProviderRouter.get_route_for_task(TaskType.SECURITY_ANALYSIS)
    assert route.preferred_provider == ProviderType.OLLAMA
    assert route.fallback_provider == ProviderType.HEURISTIC

    # Explicit request for Gemini must raise LocalOnlyPolicyViolation
    with pytest.raises(LocalOnlyPolicyViolation) as exc_info:
        ProviderRouter.get_provider_for_task(TaskType.CODE_GENERATION, explicit_provider="gemini")
    assert "strictly forbidden" in str(exc_info.value)

    # Gemini provider itself reports unavailable under local-only mode
    gemini = ProviderRegistry.get_gemini_provider()
    assert gemini.is_available() is False

@pytest.mark.asyncio
async def test_fallback_execution_and_provenance():
    settings.ai_enable_fallback = True

    # Mock Ollama failing and Gemini succeeding
    mock_ollama = AsyncMock(spec=OllamaAIProvider)
    mock_ollama.is_available.return_value = True
    mock_ollama.get_provider_name.return_value = "ollama (qwen3.5:4b)"
    mock_ollama.get_model_name.return_value = "qwen3.5:4b"

    mock_gemini = AsyncMock(spec=GeminiAIProvider)
    mock_gemini.is_available.return_value = True
    mock_gemini.get_provider_name.return_value = "google-gemini (gemini-3.5-flash)"
    mock_gemini.get_model_name.return_value = "gemini-3.5-flash"

    ProviderRegistry.register_custom_provider("ollama", mock_ollama)
    ProviderRegistry.register_custom_provider("gemini", mock_gemini)

    async def sample_action(provider):
        if "ollama" in provider.get_provider_name():
            raise RuntimeError("Ollama daemon out of memory")
        return "SUCCESSFUL_GEMINI_OUTPUT"

    result, prov = await ProviderRouter.execute_task(
        task_type=TaskType.CODE_GENERATION,
        action=sample_action,
        workflow_id="wf-test-routing"
    )

    assert result == "SUCCESSFUL_GEMINI_OUTPUT"
    assert prov.is_fallback is True
    assert "Ollama daemon out of memory" in (prov.fallback_reason or "")
    assert "google-gemini" in prov.provider
    assert prov.actual_model == "gemini-3.5-flash"
    assert prov.requested_model == "qwen3.5:4b"
    assert prov.success is True
    assert prov.latency_ms >= 0.0

@pytest.mark.asyncio
async def test_fallback_disabled_raises_primary_error():
    settings.ai_enable_fallback = False

    mock_ollama = AsyncMock(spec=OllamaAIProvider)
    mock_ollama.is_available.return_value = True
    mock_ollama.get_provider_name.return_value = "ollama (qwen3.5:4b)"
    mock_ollama.get_model_name.return_value = "qwen3.5:4b"

    ProviderRegistry.register_custom_provider("ollama", mock_ollama)

    async def failing_action(provider):
        raise RuntimeError("Local inference failed")

    with pytest.raises(RuntimeError) as exc_info:
        await ProviderRouter.execute_task(
            task_type=TaskType.CODE_GENERATION,
            action=failing_action
        )
    assert "Local inference failed" in str(exc_info.value)

@pytest.mark.asyncio
async def test_security_critical_task_never_silently_approves():
    # If all AI providers fail for SECURITY_REVIEW, do not return fake approval
    crit_ctx = RoutingContext(
        severity="CRITICAL",
        is_security_critical=True
    )

    mock_ollama = AsyncMock(spec=OllamaAIProvider)
    mock_ollama.is_available.return_value = False
    mock_gemini = AsyncMock(spec=GeminiAIProvider)
    mock_gemini.is_available.return_value = False

    ProviderRegistry.register_custom_provider("ollama", mock_ollama)
    ProviderRegistry.register_custom_provider("gemini", mock_gemini)

    # Heuristic fallback is blocked for critical security review when AI is expected
    async def review_action(provider):
        raise TimeoutError("Inference timed out during security analysis")

    with pytest.raises(TimeoutError):
        await ProviderRouter.execute_task(
            task_type=TaskType.SECURITY_REVIEW,
            action=review_action,
            context=crit_ctx
        )

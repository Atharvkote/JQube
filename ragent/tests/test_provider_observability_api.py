import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.agents.providers.provider_registry import ProviderRegistry

client = TestClient(app)

@pytest.fixture(autouse=True)
def reset_env():
    ProviderRegistry.reset()
    orig_local_only = settings.ai_local_only
    yield
    settings.ai_local_only = orig_local_only
    ProviderRegistry.reset()

def test_api_get_providers_overview():
    res = client.get("/api/v1/providers")
    assert res.status_code == 200
    data = res.json()
    assert "default_provider" in data
    assert "fallback_provider" in data
    assert "providers" in data
    assert "ollama" in data["providers"]
    assert "gemini" in data["providers"]
    assert "heuristic" in data["providers"]

def test_api_get_providers_health():
    res = client.get("/api/v1/providers/health")
    assert res.status_code == 200
    data = res.json()
    assert "ollama" in data
    assert "heuristic" in data
    assert data["heuristic"]["is_available"] is True
    assert data["heuristic"]["is_ready"] is True

def test_api_get_available_models_secrets_masked():
    res = client.get("/api/v1/providers/models")
    assert res.status_code == 200
    data = res.json()
    assert "ollama" in data
    assert "gemini" in data
    assert "configured_default_model" in data["ollama"]

    # Verify NO secrets are leaked in entire response text
    raw_text = res.text
    assert "api_key" not in raw_text.lower() or "gemini_api_key" not in raw_text
    assert "AQ.Ab8RN6" not in raw_text  # Check actual key in .env is never exposed!
    assert "AKIA" not in raw_text

def test_api_get_routing_configuration():
    res = client.get("/api/v1/providers/routing")
    assert res.status_code == 200
    data = res.json()
    assert "routes" in data
    routes = data["routes"]
    assert "CODE_GENERATION" in routes
    assert "SECURITY_ANALYSIS" in routes
    assert "SECURITY_REVIEW" in routes
    assert routes["CODE_GENERATION"]["preferred_provider"] == "ollama"
    assert routes["CODE_GENERATION"]["preferred_model"] == "qwen3.5:4b"

def test_api_local_only_mode_reflected_in_endpoints():
    settings.ai_local_only = True
    res = client.get("/api/v1/providers/models")
    assert res.status_code == 200
    data = res.json()
    assert data["local_only"] is True
    assert data["gemini"]["disabled_by_policy"] is True

    routing_res = client.get("/api/v1/providers/routing")
    assert routing_res.status_code == 200
    r_data = routing_res.json()
    assert r_data["local_only"] is True
    # In local-only mode, security review preferred provider is re-routed to Ollama
    assert r_data["routes"]["SECURITY_REVIEW"]["preferred_provider"] == "ollama"

import pytest
from unittest.mock import MagicMock, AsyncMock, patch
from app.schemas.analysis import AnalysisRequest, FindingContext
from app.schemas.remediation import PatchGenerationRequest
from app.agents.providers.gemini_provider import GeminiAIProvider
from app.agents.providers.heuristic_provider import HeuristicAIProvider
from app.agents.providers.factory import get_ai_provider

@pytest.fixture
def sample_finding():
    return FindingContext(
        finding_id="find-sqli-01",
        rule_id="java.sql.sqli",
        title="SQL Injection in UserRepository",
        severity="HIGH",
        file_path="src/main/java/UserRepository.java",
        code_snippet="String q = 'SELECT * FROM users WHERE name = ' + name;"
    )

def test_missing_api_key_falls_back_gracefully():
    provider = GeminiAIProvider(api_key="")
    assert provider.is_available() is False
    assert "google-gemini" in provider.get_provider_name()

@pytest.mark.asyncio
async def test_missing_key_executes_fallback(sample_finding):
    provider = GeminiAIProvider(api_key="")
    req = AnalysisRequest(finding=sample_finding)
    res = await provider.analyze_finding(req)
    assert res is not None
    assert "SQL" in res.root_cause or "injection" in res.root_cause.lower()
    assert res.confidence_score >= 0.9

@pytest.mark.asyncio
async def test_mocked_gemini_analysis_success(sample_finding):
    provider = GeminiAIProvider(api_key="fake-gemini-test-key", model="gemini-2.0-flash")
    
    mock_response = MagicMock()
    mock_response.text = """{
        "root_cause": "Improper neutralization of special elements used in a SQL Command (CWE-89).",
        "vulnerability_explanation": "Untrusted input concatenated into SQL statement dynamically.",
        "attack_scenario": "Adversary injects ' OR 1=1 -- to dump users table.",
        "technical_impact": "Loss of Confidentiality and Integrity.",
        "business_impact": "Unauthorized database exfiltration.",
        "confidence_score": 0.98,
        "confidence_assessment": "VERIFIED_BY_GEMINI",
        "recommended_fix": "Use PreparedStatement with parameter placeholders (?).",
        "alternative_fixes": ["Adopt Spring Data JPA derived queries"],
        "affected_files": ["src/main/java/UserRepository.java"],
        "proposed_changes_summary": "Replace dynamic string query with PreparedStatement.",
        "regression_risks": ["Ensure parameter mapping matches database schema."],
        "verification_plan": ["Run unit test with injection payloads", "Execute Semgrep rescan"],
        "references": ["https://cwe.mitre.org/data/definitions/89.html"]
    }"""
    
    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = mock_response
    provider._client = mock_client
    
    req = AnalysisRequest(finding=sample_finding)
    res = await provider.analyze_finding(req)
    
    assert res.confidence_score == 0.98
    assert "CWE-89" in res.root_cause
    assert res.model_used == "gemini-gemini-2.0-flash"
    assert len(res.verification_plan) == 2

@pytest.mark.asyncio
async def test_mocked_gemini_patch_success(sample_finding):
    provider = GeminiAIProvider(api_key="fake-gemini-test-key", model="gemini-2.0-flash")
    
    mock_response = MagicMock()
    import json as _j
    mock_response.text = _j.dumps({
        "original_code": "String q = 'SELECT * FROM users WHERE name = ' + name;",
        "patched_code": "String q = 'SELECT * FROM users WHERE name = ?';",
        "unified_diff": "--- a/src/main/java/UserRepository.java\n+++ b/src/main/java/UserRepository.java\n@@ -1,1 +1,1 @@\n-String q = 'SELECT * FROM users WHERE name = ' + name;\n+String q = 'SELECT * FROM users WHERE name = ?';\n",
        "rationale": "Parameterized query parameter binding.",
        "description": "Fix SQL injection via PreparedStatement placeholder."
    })
    
    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = mock_response
    provider._client = mock_client
    
    req = PatchGenerationRequest(finding=sample_finding)
    patch_res = await provider.generate_patch(req)
    
    assert patch_res.model_provider == "google-gemini"
    assert patch_res.patch_hash is not None
    assert "PreparedStatement" in patch_res.description

def test_factory_returns_provider():
    provider = get_ai_provider("heuristic")
    assert isinstance(provider, HeuristicAIProvider)

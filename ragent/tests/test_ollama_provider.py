import asyncio
import json
import httpx
import pytest

from app.agents.providers.ollama_provider import (
    OllamaAIProvider,
    OllamaConnectionError,
    OllamaTimeoutError,
    OllamaModelNotFoundError,
    OllamaResponseError,
    OllamaResponseParseError,
    OllamaEmptyResponseError
)
from app.schemas.analysis import FindingContext, AnalysisRequest
from app.schemas.remediation import PatchGenerationRequest

@pytest.fixture
def finding():
    return FindingContext(
        finding_id="find-ollama-01",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/Service.java"
    )

@pytest.mark.asyncio
async def test_ollama_chat_success():
    def handler(request: httpx.Request):
        assert request.url.path == "/api/chat"
        payload = json.loads(request.content.decode("utf-8"))
        assert payload["model"] == "qwen3.5:4b"
        assert payload["messages"][0]["role"] == "user"
        assert "Hello" in payload["messages"][0]["content"]

        return httpx.Response(200, json={
            "model": "qwen3.5:4b",
            "message": {
                "role": "assistant",
                "content": "Hello! I am ready to remediate code securely."
            },
            "done": True
        })

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    res = await provider.chat([{"role": "user", "content": "Hello"}])
    assert "ready to remediate" in res
    assert provider.get_model_name() == "qwen3.5:4b"
    assert "ollama" in provider.get_provider_name()

@pytest.mark.asyncio
async def test_ollama_generate_code_extracts_markdown():
    code_text = (
        "Here is the remediated method:\n\n"
        "```java\n"
        "public void secureMethod(String param) {\n"
        "    // parameterized\n"
        "}\n"
        "```\n\n"
        "Hope this helps."
    )
    def handler(request: httpx.Request):
        return httpx.Response(200, json={
            "model": "qwen3.5:4b",
            "message": {"role": "assistant", "content": code_text},
            "done": True
        })

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    code = await provider.generate_code(prompt="Fix vulnerability")
    assert code is not None
    assert "public void secureMethod" in code
    assert "Here is the" not in code
    assert "```" not in code

@pytest.mark.asyncio
async def test_ollama_analyze_finding(finding: FindingContext):
    analysis_json = {
        "root_cause": "Dynamic query concatenation",
        "vulnerability_explanation": "Untrusted input directly enters SQL query.",
        "attack_scenario": "Attacker sends ' OR 1=1",
        "technical_impact": "Data leak",
        "business_impact": "Breach of compliance",
        "confidence_score": 0.96,
        "confidence_assessment": "HIGH",
        "recommended_fix": "Use PreparedStatement",
        "alternative_fixes": ["Use ORM"],
        "affected_files": ["src/main/java/Service.java"],
        "proposed_changes_summary": "Parameterize query",
        "regression_risks": [],
        "verification_plan": ["Run test suite"],
        "references": []
    }
    def handler(request: httpx.Request):
        payload = json.loads(request.content.decode("utf-8"))
        assert payload.get("format") == "json"
        return httpx.Response(200, json={
            "model": "qwen3.5:4b",
            "message": {"role": "assistant", "content": json.dumps(analysis_json)},
            "done": True
        })

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    req = AnalysisRequest(finding=finding)
    resp = await provider.analyze_finding(req)
    assert resp.finding_id == "find-ollama-01"
    assert resp.root_cause == "Dynamic query concatenation"
    assert "ollama" in resp.model_used

@pytest.mark.asyncio
async def test_ollama_generate_patch(finding: FindingContext):
    diff_content = (
        "--- a/src/main/java/Service.java\n"
        "+++ b/src/main/java/Service.java\n"
        "@@ -10,3 +10,3 @@\n"
        "- Statement stmt = conn.createStatement();\n"
        "+ PreparedStatement stmt = conn.prepareStatement(sql);\n"
    )
    patch_json = {
        "original_code": "Statement stmt = conn.createStatement();",
        "patched_code": "PreparedStatement stmt = conn.prepareStatement(sql);",
        "unified_diff": diff_content,
        "rationale": "Use parameterized queries",
        "description": "Fix SQL injection vulnerability"
    }
    def handler(request: httpx.Request):
        return httpx.Response(200, json={
            "model": "qwen3.5:4b",
            "message": {"role": "assistant", "content": json.dumps(patch_json)},
            "done": True
        })

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    req = PatchGenerationRequest(finding=finding)
    patch_resp = await provider.generate_patch(req)
    assert patch_resp.finding_id == "find-ollama-01"
    assert "PreparedStatement" in patch_resp.patched_code
    assert patch_resp.patch_hash != ""
    assert patch_resp.model_provider == "ollama"

@pytest.mark.asyncio
async def test_ollama_model_not_found():
    def handler(request: httpx.Request):
        return httpx.Response(404, text='{"error":"model \'qwen3.5:4b\' not found, try pulling it first"}')

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    with pytest.raises(OllamaModelNotFoundError) as exc_info:
        await provider.chat([{"role": "user", "content": "hi"}])
    assert "not installed in local Ollama" in str(exc_info.value)

@pytest.mark.asyncio
async def test_ollama_connection_error():
    def handler(request: httpx.Request):
        raise httpx.ConnectError("Connection refused on port 11434")

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    with pytest.raises(OllamaConnectionError) as exc_info:
        await provider.chat([{"role": "user", "content": "hi"}])
    assert "Connection failed" in str(exc_info.value)

@pytest.mark.asyncio
async def test_ollama_timeout_error():
    def handler(request: httpx.Request):
        raise httpx.TimeoutException("Read timed out")

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    with pytest.raises(OllamaTimeoutError) as exc_info:
        await provider.chat([{"role": "user", "content": "hi"}])
    assert "timed out" in str(exc_info.value)

@pytest.mark.asyncio
async def test_ollama_empty_response():
    def handler(request: httpx.Request):
        return httpx.Response(200, json={
            "model": "qwen3.5:4b",
            "message": {"role": "assistant", "content": "   "},
            "done": True
        })

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    with pytest.raises(OllamaEmptyResponseError) as exc_info:
        await provider.chat([{"role": "user", "content": "hi"}])
    assert "empty response content" in str(exc_info.value)

@pytest.mark.asyncio
async def test_ollama_malformed_json_repair():
    # Model returned JSON wrapped with markdown or slight trailing garbage
    raw_content = "```json\n{\"root_cause\": \"Repaired root cause\", \"confidence_score\": 0.99}\n```"
    def handler(request: httpx.Request):
        return httpx.Response(200, json={
            "model": "qwen3.5:4b",
            "message": {"role": "assistant", "content": raw_content},
            "done": True
        })

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    parsed = provider._parse_json_safe(raw_content)
    assert parsed["root_cause"] == "Repaired root cause"
    assert parsed["confidence_score"] == 0.99

@pytest.mark.asyncio
async def test_ollama_secret_redaction_before_transmission():
    recorded_content = None
    def handler(request: httpx.Request):
        nonlocal recorded_content
        payload = json.loads(request.content.decode("utf-8"))
        recorded_content = payload["messages"][0]["content"]
        return httpx.Response(200, json={
            "model": "qwen3.5:4b",
            "message": {"role": "assistant", "content": "safe output"},
            "done": True
        })

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    # Message contains raw AWS access key
    raw_prompt = "Review line with key AKIAIOSFODNN7EXAMPLE credentials"
    await provider.chat([{"role": "user", "content": raw_prompt}])

    assert recorded_content is not None
    assert "AKIA" not in recorded_content
    assert "[REDACTED_SECRET]" in recorded_content

@pytest.mark.asyncio
async def test_ollama_health_check_probes_tags():
    def handler(request: httpx.Request):
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={
                "models": [
                    {"name": "qwen3.5:4b"},
                    {"name": "deepseek-coder:6.7b"}
                ]
            })
        return httpx.Response(404)

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler), base_url="http://localhost:11434")
    provider = OllamaAIProvider(client=client)

    health = await provider.health_check()
    assert health.is_available is True
    assert health.is_ready is True
    assert "qwen3.5:4b" in health.available_models
    assert health.last_error is None
    assert health.latency_ms is not None

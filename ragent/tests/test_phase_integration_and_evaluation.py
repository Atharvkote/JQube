import hashlib
import json
import pytest
import httpx
from pathlib import Path
from unittest.mock import AsyncMock, patch

from app.config import settings
from app.workflow.orchestrator import AgentWorkflowOrchestrator
from app.workflow.context import WorkflowStateManager
from app.generation.engine import PatchGenerationEngine
from app.review.review_engine import PatchReviewEngine
from app.review.reviewers.model_reviewers import ModelReviewer, get_model_reviewers
from app.review.review_context import ReviewContext
from app.schemas.workflow import WorkflowRequest, WorkflowStatus, RemediationPlan
from app.schemas.analysis import FindingContext, AnalysisResponse
from app.schemas.generation import PatchGenerationResult, GenerationStatus
from app.schemas.remediation import PatchGenerationResponse
from app.schemas.review import ReviewerType, ReviewerStatus, PatchReviewStatus
from app.agents.providers.provider_registry import ProviderRegistry
from app.agents.providers.ollama_provider import OllamaAIProvider
from app.agents.providers.gemini_provider import GeminiAIProvider
from app.evaluation.harness import RemediationEvaluationHarness

@pytest.fixture
def java_repo(tmp_path: Path):
    WorkflowStateManager.clear()
    ProviderRegistry.reset()

    src_dir = tmp_path / "src" / "main" / "java" / "net" / "jqube"
    src_dir.mkdir(parents=True)
    f = src_dir / "AccountService.java"
    f.write_text("""package net.jqube;
import java.sql.Connection;
import java.sql.Statement;

public class AccountService {
    private Connection conn;
    public void getAccount(String id) throws Exception {
        Statement stmt = conn.createStatement();
        String sql = "SELECT * FROM accounts WHERE id = '" + id + "'";
        stmt.executeQuery(sql);
    }
}
""", encoding="utf-8")

    test_dir = tmp_path / "src" / "test" / "java" / "net" / "jqube"
    test_dir.mkdir(parents=True)
    tf = test_dir / "AccountServiceTest.java"
    tf.write_text("""package net.jqube;
import org.junit.jupiter.api.Test;
public class AccountServiceTest {
    @Test public void testGet() {}
}
""", encoding="utf-8")

    return tmp_path

def hash_workspace_files(root: Path):
    hashes = {}
    for p in sorted(root.rglob("*")):
        if p.is_file():
            hashes[str(p.relative_to(root)).replace("\\", "/")] = hashlib.sha256(p.read_bytes()).hexdigest()
    return hashes

@pytest.mark.asyncio
async def test_phase3_generation_through_ollama(java_repo: Path):
    pre_hashes = hash_workspace_files(java_repo)

    # Mock Ollama returning remediated Java code
    safe_java_code = (
        "package net.jqube;\n"
        "import java.sql.Connection;\n"
        "import java.sql.PreparedStatement;\n\n"
        "public class AccountService {\n"
        "    private Connection conn;\n"
        "    public void getAccount(String id) throws Exception {\n"
        "        String sql = \"SELECT * FROM accounts WHERE id = ?\";\n"
        "        try (PreparedStatement pstmt = conn.prepareStatement(sql)) {\n"
        "            pstmt.setString(1, id);\n"
        "            pstmt.executeQuery();\n"
        "        }\n"
        "    }\n"
        "}\n"
    )

    mock_ollama = AsyncMock(spec=OllamaAIProvider)
    mock_ollama.is_available.return_value = True
    mock_ollama.get_provider_name.return_value = "ollama (qwen3.5:4b)"
    mock_ollama.get_model_name.return_value = "qwen3.5:4b"
    mock_ollama.generate_code.return_value = safe_java_code
    mock_ollama.analyze_finding.return_value = AnalysisResponse(
        finding_id="find-integ-01",
        affected_symbol="getAccount",
        root_cause="SQL string concatenation",
        vulnerability_explanation="Direct concatenation in query",
        attack_scenario="Attacker sends ' OR 1=1",
        technical_impact="Confidentiality breach",
        business_impact="Compliance breach",
        confidence_score=0.98,
        confidence_assessment="HIGH",
        recommended_fix="Use PreparedStatement",
        alternative_fixes=[],
        affected_files=["src/main/java/net/jqube/AccountService.java"],
        proposed_changes_summary="Parameterize query with PreparedStatement",
        regression_risks=[],
        verification_plan=["Verify query syntax"],
        references=[],
        model_used="ollama-qwen3.5:4b",
        analysis_timestamp="2026-11-15T00:00:00Z"
    )
    ProviderRegistry.register_custom_provider("ollama", mock_ollama)

    finding = FindingContext(
        finding_id="find-integ-01",
        rule_id="java.sql.sqli",
        title="SQL Injection in getAccount",
        severity="HIGH",
        file_path="src/main/java/net/jqube/AccountService.java",
        line_number=8
    )
    req = WorkflowRequest(
        workspace_path=str(java_repo),
        finding=finding,
        commit_sha="commit-p6-01",
        model_provider="ollama"
    )

    wf_res = await AgentWorkflowOrchestrator.run_workflow(req)
    assert wf_res.final_status == WorkflowStatus.COMPLETED

    patch_res = await PatchGenerationEngine.generate_for_workflow(
        workflow_id=wf_res.workflow_id,
        model_provider="ollama"
    )

    assert patch_res.generation_status == GenerationStatus.COMPLETED
    assert patch_res.patch_hash != ""
    assert any("AccountService.java" in f for f in patch_res.changed_files)

    # Verify workspace was not mutated
    assert hash_workspace_files(java_repo) == pre_hashes

@pytest.mark.asyncio
async def test_phase4_model_reviewer_integration(java_repo: Path):
    review_output = json.dumps({
        "status": "PASSED",
        "summary": "Independent security review passed without critical findings.",
        "findings": []
    })

    mock_gemini = AsyncMock(spec=GeminiAIProvider)
    mock_gemini.is_available.return_value = True
    mock_gemini.get_provider_name.return_value = "google-gemini (gemini-3.5-flash)"
    mock_gemini.get_model_name.return_value = "gemini-3.5-flash"
    mock_gemini.chat.return_value = review_output
    ProviderRegistry.register_custom_provider("gemini", mock_gemini)

    reviewer = ModelReviewer(ReviewerType.SECURITY, "gemini")
    assert reviewer.reviewer_type == ReviewerType.SECURITY
    assert "gemini" in reviewer.provider.get_provider_name()

@pytest.mark.asyncio
async def test_phase4_model_reviewer_invalid_json_fails_explicitly(java_repo: Path):
    mock_ollama = AsyncMock(spec=OllamaAIProvider)
    mock_ollama.is_available.return_value = True
    mock_ollama.get_provider_name.return_value = "ollama (qwen3.5:4b)"
    mock_ollama.get_model_name.return_value = "qwen3.5:4b"
    mock_ollama.chat.return_value = "I think the code looks okay but this is not JSON."
    ProviderRegistry.register_custom_provider("ollama", mock_ollama)

    reviewer = ModelReviewer(ReviewerType.CODE_QUALITY, "ollama")
    
    finding = FindingContext(finding_id="f1", rule_id="rule", title="title", severity="HIGH", file_path="f.java")
    plan = RemediationPlan(
        plan_id="p1", workflow_id="w1", finding_id="f1",
        objective="obj", root_cause_summary="rc", proposed_strategy="ps",
        implementation_steps=[],
        target_files=["f.java"], expected_behavior="eb"
    )
    patch = PatchGenerationResult(
        generation_id="g1", workflow_id="w1", execution_id="e1",
        finding_id="f1", generation_status=GenerationStatus.COMPLETED,
        patch_hash="h1", created_at="2026-01-01T00:00:00Z"
    )
    
    ctx = ReviewContext(
        workflow_id="w1",
        patch_result=patch,
        finding=finding,
        plan=plan,
        workspace_root=java_repo,
        review_round=1
    )
    res = await reviewer.review(ctx)

    assert res.status == ReviewerStatus.FAILED
    assert "error" in res.summary.lower() or "not valid json" in res.summary.lower()

@pytest.mark.asyncio
async def test_evaluation_harness_comparison():
    diff = "--- a/Service.java\n+++ b/Service.java\n@@ -1,1 +1,1 @@\n-old\n+PreparedStatement\n"
    res = PatchGenerationResponse(
        finding_id="f1",
        file_path="src/main/java/Service.java",
        original_code="old",
        patched_code="PreparedStatement",
        unified_diff=diff,
        rationale="Fix",
        description="Fix",
        patch_hash="abc123hash",
        model_provider="mock",
        model_version="v1",
        is_secret_remediation=False,
        generation_timestamp="2026-11-15T00:00:00Z"
    )

    mock_ollama = AsyncMock(spec=OllamaAIProvider)
    mock_ollama.is_available.return_value = True
    mock_ollama.get_provider_name.return_value = "ollama (qwen3.5:4b)"
    mock_ollama.generate_patch.return_value = res

    mock_gemini = AsyncMock(spec=GeminiAIProvider)
    mock_gemini.is_available.return_value = True
    mock_gemini.get_provider_name.return_value = "google-gemini (gemini-3.5-flash)"
    mock_gemini.generate_patch.return_value = res

    ProviderRegistry.register_custom_provider("ollama", mock_ollama)
    ProviderRegistry.register_custom_provider("gemini", mock_gemini)

    report = await RemediationEvaluationHarness.run_full_comparison()

    assert report.machine_profile == "16GB RAM / Single Local Worker (qwen3.5:4b)"
    assert len(report.strategies_evaluated) == 3
    assert "ollama-only" in report.metrics_by_strategy
    assert "gemini-only" in report.metrics_by_strategy
    assert "hybrid" in report.metrics_by_strategy

    hybrid_metrics = report.metrics_by_strategy["hybrid"]
    assert hybrid_metrics.total_tasks >= 3
    assert hybrid_metrics.successful_patches > 0
    assert hybrid_metrics.syntax_valid_count > 0
    assert hybrid_metrics.average_latency_ms >= 0.0

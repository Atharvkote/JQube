import pytest
from app.schemas.analysis import AnalysisRequest, FindingContext
from app.schemas.remediation import PatchGenerationRequest
from app.schemas.verification import PatchVerificationRequest
from app.agents.security_analyst import SecurityAnalystAgent
from app.agents.patch_generator import PatchGeneratorAgent
from app.agents.verification_engine import VerificationEngine

@pytest.mark.asyncio
async def test_sqli_analysis_and_patch():
    finding = FindingContext(
        finding_id="find-123",
        rule_id="java.sql.sqli",
        title="SQL Injection Detected in User query",
        severity="HIGH",
        file_path="src/main/java/net/jqube/Repo.java",
        code_snippet='String query = "SELECT * FROM users WHERE name = " + input;'
    )
    
    # 1. Analyze
    analysis_req = AnalysisRequest(finding=finding, model_provider='heuristic')
    analysis = await SecurityAnalystAgent.analyze(analysis_req)
    assert "SQL" in analysis.root_cause or "injection" in analysis.root_cause.lower()
    assert analysis.confidence_score >= 0.9
    assert len(analysis.verification_plan) > 0

    # 2. Generate Patch
    patch_req = PatchGenerationRequest(finding=finding, model_provider='heuristic')
    patch = await PatchGeneratorAgent.generate_patch(patch_req)
    assert "PreparedStatement" in patch.patched_code
    assert patch.patch_hash is not None

    # 3. Verify Patch
    verif_req = PatchVerificationRequest(
        file_path=patch.file_path,
        original_code=patch.original_code,
        patched_code=patch.patched_code,
        unified_diff=patch.unified_diff,
        patch_hash=patch.patch_hash,
        rule_id="java.sql.sqli"
    )
    verif_res = VerificationEngine.verify_patch(verif_req)
    assert verif_res.status == "PASSED"
    assert verif_res.passed is True

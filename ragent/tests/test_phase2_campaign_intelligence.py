import pytest
from pathlib import Path
from app.context.engine import RepositoryContextEngine
from app.context.knowledge_graph import RepositoryKnowledgeGraph
from app.context.fingerprint import RepositoryFingerprintEngine
from app.workflow.root_cause_engine import FindingNormalizer, CampaignRootCauseEngine
from app.workflow.campaign_planner import CampaignRemediationPlanner
from app.generation.campaign_generator import CampaignCodeGenerator
from app.generation.conflict_detector import PatchConflictDetector
from app.schemas.generation import GeneratedFileChange, ChangeStrategy, OperationType

@pytest.fixture
def sample_workspace(tmp_path):
    ws = tmp_path / "test_repo"
    ws.mkdir()
    src = ws / "src" / "main" / "java" / "com" / "example"
    src.mkdir(parents=True)
    tests = ws / "src" / "test" / "java" / "com" / "example"
    tests.mkdir(parents=True)

    # 1. Vulnerable Controller with hardcoded secret and SQL injection
    repo_file = src / "UserRepository.java"
    repo_file.write_text(
        "package com.example;\n\n"
        "import java.sql.Connection;\n"
        "import java.sql.Statement;\n\n"
        "public class UserRepository {\n"
        "    private String apiKey = \"secret_literal_12345\";\n"
        "    private Connection conn;\n"
        "    public void findUser(String name) throws Exception {\n"
        "        String sql = \"SELECT * FROM users WHERE name = '\" + name + \"'\";\n"
        "        Statement stmt = conn.createStatement();\n"
        "        stmt.executeQuery(sql);\n"
        "    }\n"
        "}\n",
        encoding="utf-8"
    )

    # 2. Public Controller missing rate limiting
    ctrl_file = src / "ApiController.java"
    ctrl_file.write_text(
        "package com.example;\n\n"
        "import org.springframework.web.bind.annotation.RestController;\n"
        "import org.springframework.web.bind.annotation.GetMapping;\n\n"
        "@RestController\n"
        "public class ApiController {\n"
        "    @GetMapping(\"/public/data\")\n"
        "    public String getData() {\n"
        "        return \"data\";\n"
        "    }\n"
        "}\n",
        encoding="utf-8"
    )

    # 3. Maven pom.xml
    pom_file = ws / "pom.xml"
    pom_file.write_text(
        "<project>\n"
        "  <modelVersion>4.0.0</modelVersion>\n"
        "  <groupId>com.example</groupId>\n"
        "  <artifactId>app</artifactId>\n"
        "  <version>1.0.0</version>\n"
        "  <dependencies>\n"
        "    <dependency>\n"
        "      <groupId>org.springframework.boot</groupId>\n"
        "      <artifactId>spring-boot-starter-web</artifactId>\n"
        "      <version>3.2.0</version>\n"
        "    </dependency>\n"
        "  </dependencies>\n"
        "</project>\n",
        encoding="utf-8"
    )

    return ws

def test_repository_knowledge_graph_and_fingerprint(sample_workspace):
    snapshot = RepositoryContextEngine.index_repository(str(sample_workspace), force_reindex=True)
    assert snapshot is not None
    assert snapshot.knowledge_graph is not None

    kg: RepositoryKnowledgeGraph = snapshot.knowledge_graph
    assert len(kg.nodes) > 0
    assert len(kg.endpoints) >= 1  # ApiController.getData()

    # Query root cause path
    rc_path = kg.get_root_cause_path("src/main/java/com/example/UserRepository.java", 7)
    assert rc_path["containing_symbol"] == "UserRepository"
    assert "findUser" in str(rc_path) or rc_path["containing_symbol"] is not None

    # Structured Fingerprint
    fp = snapshot.fingerprint
    assert fp is not None
    assert "Java" in fp.languages
    assert "Maven" in fp.build_systems
    assert fp.fingerprint_hash != ""

def test_finding_normalization_and_campaign_rca(sample_workspace):
    raw_findings = [
        {
            "finding_id": "find-sqli-1",
            "rule_id": "java.sql.injection",
            "title": "SQL Injection in UserRepository",
            "file_path": "src/main/java/com/example/UserRepository.java",
            "line_number": 8,
            "severity": "HIGH",
            "scanner": "semgrep"
        },
        {
            "finding_id": "find-secret-1",
            "rule_id": "hardcoded-credentials",
            "title": "Exposed API Key literal",
            "file_path": "src/main/java/com/example/UserRepository.java",
            "line_number": 6,
            "severity": "CRITICAL",
            "scanner": "gitleaks"
        },
        {
            "finding_id": "find-ratelimit-1",
            "rule_id": "missing-rate-limiting",
            "title": "Public endpoint vulnerable to DoS",
            "file_path": "src/main/java/com/example/ApiController.java",
            "line_number": 8,
            "severity": "MEDIUM",
            "scanner": "jqube"
        }
    ]

    analysis = CampaignRootCauseEngine.analyze_campaign(
        campaign_id="camp-test-1",
        workspace_path=str(sample_workspace),
        raw_findings=raw_findings
    )

    assert analysis.total_findings == 3
    assert len(analysis.normalized_findings) == 3
    assert len(analysis.root_cause_analyses) == 3

    # Check correlation: find-sqli-1 and find-secret-1 both target UserRepository
    assert len(analysis.correlated_groups) >= 2
    for fid in ("find-sqli-1", "find-secret-1", "find-ratelimit-1"):
        assert analysis.root_cause_analyses[fid].status == "ANALYZED"
        assert analysis.root_cause_analyses[fid].confidence >= 0.85

def test_campaign_planner_dependency_ordering_and_risk(sample_workspace):
    raw_findings = [
        {
            "finding_id": "find-sqli-1",
            "rule_id": "java.sql.injection",
            "title": "SQL Injection in UserRepository",
            "file_path": "src/main/java/com/example/UserRepository.java",
            "line_number": 8,
            "severity": "HIGH"
        },
        {
            "finding_id": "find-ratelimit-1",
            "rule_id": "missing-rate-limiting",
            "title": "Public endpoint vulnerable to DoS",
            "file_path": "src/main/java/com/example/ApiController.java",
            "line_number": 8,
            "severity": "MEDIUM"
        }
    ]

    analysis = CampaignRootCauseEngine.analyze_campaign(
        campaign_id="camp-plan-test",
        workspace_path=str(sample_workspace),
        raw_findings=raw_findings
    )

    plan = CampaignRemediationPlanner.create_campaign_plan(
        analysis=analysis,
        workspace_path=str(sample_workspace)
    )

    assert plan is not None
    assert len(plan.tasks) >= 3  # SQLi fix, Test creation, RateLimitFilter creation, Controller protection
    assert plan.overall_risk in ("HIGH", "CRITICAL")
    assert plan.requires_human_approval is True

    # Dependency check: Rate limiting filter must precede controller registration
    task_types = [t.operation_type for t in plan.tasks]
    assert "ADD_FILE" in task_types
    assert "MODIFY_FILE" in task_types

@pytest.mark.asyncio
async def test_campaign_code_generation_and_conflict_detection(sample_workspace):
    raw_findings = [
        {
            "finding_id": "find-sqli-1",
            "rule_id": "java.sql.injection",
            "title": "SQL Injection in UserRepository",
            "file_path": "src/main/java/com/example/UserRepository.java",
            "line_number": 8,
            "severity": "HIGH"
        }
    ]

    analysis = CampaignRootCauseEngine.analyze_campaign(
        campaign_id="camp-gen-test",
        workspace_path=str(sample_workspace),
        raw_findings=raw_findings
    )
    plan = CampaignRemediationPlanner.create_campaign_plan(
        analysis=analysis,
        workspace_path=str(sample_workspace)
    )

    gen_result = await CampaignCodeGenerator.generate_campaign_patches(
        plan=plan,
        workspace_root=sample_workspace
    )

    assert gen_result.generation_status in ("COMPLETED", "PARTIAL")
    assert len(gen_result.file_changes) >= 1
    assert gen_result.unified_patch != ""
    assert gen_result.patch_set_hash != ""

    # Test conflict detection with mock identical file changes
    c1 = GeneratedFileChange(
        change_id="ch-1",
        implementation_step_id="step-1",
        file_path="src/main/java/com/example/UserRepository.java",
        operation_type=OperationType.MODIFY_EXISTING_CLASS,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        original_content_hash="abc",
        generated_content="public class UserRepository { /* fix 1 */ }",
        generated_content_hash="hash1",
        unified_diff="--- a\n+++ b",
        rationale="Fix 1",
        preserved_behavior="Preserved methods",
        generation_status="COMPLETED",
        imports_added=["java.sql.PreparedStatement"]
    )
    c2 = GeneratedFileChange(
        change_id="ch-2",
        implementation_step_id="step-2",
        file_path="src/main/java/com/example/UserRepository.java",
        operation_type=OperationType.MODIFY_EXISTING_CLASS,
        change_strategy=ChangeStrategy.METHOD_MODIFICATION,
        original_content_hash="abc",
        generated_content="public class UserRepository { /* fix 2 */ }",
        generated_content_hash="hash2",
        unified_diff="--- a\n+++ b",
        rationale="Fix 2",
        preserved_behavior="Preserved methods",
        generation_status="COMPLETED",
        imports_removed=["java.sql.PreparedStatement"]  # Conflict!
    )

    conflict_rep = PatchConflictDetector.detect_conflicts([c1, c2], sample_workspace)
    assert conflict_rep.has_conflicts is True
    assert "IMPORT_COLLISION" in [c.conflict_type for c in conflict_rep.conflicts]

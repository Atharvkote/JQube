import hashlib
import pytest
from pathlib import Path

from app.workflow.orchestrator import AgentWorkflowOrchestrator
from app.workflow.context import WorkflowStateManager
from app.generation.engine import PatchGenerationEngine
from app.review.review_engine import PatchReviewEngine
from app.verification.remediation_controller import RemediationController
from app.verification.feedback_store import FeedbackStore
from app.schemas.workflow import WorkflowRequest, WorkflowStatus
from app.schemas.analysis import FindingContext
from app.schemas.generation import GenerationStatus
from app.schemas.review import PatchReviewStatus
from app.schemas.verification_feedback import (
    VerificationFeedback, FeedbackCategory, VerificationStatus,
    FailureContext, RemediationState
)

@pytest.fixture
def spring_boot_repo(tmp_path: Path):
    WorkflowStateManager.clear()
    FeedbackStore.clear()

    pom = tmp_path / "pom.xml"
    pom.write_text("""<project xmlns="http://maven.apache.org/POM/4.0.0">
    <modelVersion>4.0.0</modelVersion>
    <groupId>net.jqube</groupId>
    <artifactId>demo-app</artifactId>
    <version>1.0.0</version>
</project>""", encoding="utf-8")

    src_dir = tmp_path / "src" / "main" / "java" / "net" / "jqube"
    src_dir.mkdir(parents=True)
    repo_file = src_dir / "UserRepository.java"
    repo_file.write_text("""package net.jqube;

import java.sql.Connection;
import java.sql.Statement;

public class UserRepository {
    private Connection connection;

    public void findUser(String name) throws Exception {
        String sql = "SELECT * FROM users WHERE name = '" + name + "'";
        Statement stmt = connection.createStatement();
        stmt.executeQuery(sql);
    }

    public int getActiveUserCount() {
        return 42;
    }
}
""", encoding="utf-8")

    test_dir = tmp_path / "src" / "test" / "java" / "net" / "jqube"
    test_dir.mkdir(parents=True)
    test_file = test_dir / "UserRepositoryTest.java"
    test_file.write_text("""package net.jqube;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

public class UserRepositoryTest {
    @Test
    public void testFindUser() {
        assertTrue(true);
    }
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
async def test_e2e_remediation_lifecycle_and_immutability(spring_boot_repo: Path):
    # Step 0: Record initial snapshot of workspace
    pre_hashes = hash_workspace_files(spring_boot_repo)
    assert len(pre_hashes) >= 3

    # Step 1: Intake & Planning via Phase 2
    finding = FindingContext(
        finding_id="find-e2e-sqli",
        rule_id="java.sql.sqli",
        title="SQL Injection in findUser",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserRepository.java",
        line_number=9,
        cwe="CWE-89"
    )
    wf_req = WorkflowRequest(
        workspace_path=str(spring_boot_repo),
        finding=finding,
        commit_sha="commit-e2e-base",
        model_provider="heuristic"
    )
    wf_res = await AgentWorkflowOrchestrator.run_workflow(wf_req)
    assert wf_res.final_status == WorkflowStatus.COMPLETED
    wf_id = wf_res.workflow_id

    # Step 2: Generate Initial Candidate Patch via Phase 3
    initial_patch = await PatchGenerationEngine.generate_for_workflow(
        workflow_id=wf_id,
        model_provider="heuristic"
    )
    assert initial_patch.generation_status == GenerationStatus.COMPLETED
    initial_hash = initial_patch.patch_hash
    initial_gen_id = initial_patch.generation_id

    # Step 3: Run Phase 4 Multi-Perspective Review
    initial_review = await PatchReviewEngine.review_patch(
        workflow_id=wf_id,
        patch_result=initial_patch,
        model_provider="heuristic"
    )
    assert initial_review.review_status in (
        PatchReviewStatus.APPROVED_FOR_VERIFICATION,
        PatchReviewStatus.APPROVED_WITH_WARNINGS
    )

    # Immutability Check 1
    assert hash_workspace_files(spring_boot_repo) == pre_hashes

    # Step 4: Simulate JQube Independent Verification Failure (SECURITY_RESCAN_FINDING)
    rescan_feedback = VerificationFeedback(
        feedback_id="fb-e2e-01",
        idempotency_key="idem-e2e-01",
        workflow_id=wf_id,
        finding_id="find-e2e-sqli",
        generation_id=initial_gen_id,
        patch_hash=initial_hash,
        base_commit_sha="commit-e2e-base",
        verification_attempt_id="v-att-e2e-1",
        verification_status=VerificationStatus.FAILED,
        feedback_category=FeedbackCategory.SECURITY_RESCAN_FINDING,
        summary="Security rescan detected unresolved SQL injection in UserRepository.findUser",
        created_at="2026-11-15T01:00:00Z",
        failure_context=FailureContext(
            rule_id="java.sql.sqli",
            message="Concatenation persists in SQL statement",
            affected_file="src/main/java/net/jqube/UserRepository.java",
            line_number=9
        ),
        affected_files=["src/main/java/net/jqube/UserRepository.java"]
    )

    decision_1 = await RemediationController.process_feedback(
        workflow_id=wf_id,
        feedback=rescan_feedback,
        max_attempts=3,
        model_provider="heuristic"
    )

    # Step 5: Verify R-Agent Formulates Targeted Correction & Produces New Candidate
    assert decision_1.remediation_status == RemediationState.READY_FOR_VERIFICATION
    assert decision_1.action_taken == "CORRECTED_AND_REVIEWED"
    assert decision_1.blocking is False
    assert decision_1.candidate_patch_result is not None
    assert decision_1.candidate_review_result is not None

    revised_gen_id = decision_1.candidate_patch_result.generation_id
    revised_patch_hash = decision_1.candidate_patch_result.patch_hash
    assert revised_gen_id != initial_gen_id
    assert revised_patch_hash != initial_hash

    # Verify history is bound
    ctx = WorkflowStateManager.get(wf_id)
    assert len(ctx.remediation_history) == 1
    attempt1 = ctx.remediation_history[0]
    assert attempt1.generation_id == revised_gen_id
    assert attempt1.patch_hash == revised_patch_hash
    assert attempt1.feedback_category == FeedbackCategory.SECURITY_RESCAN_FINDING

    # Immutability Check 2
    assert hash_workspace_files(spring_boot_repo) == pre_hashes

    # Step 6: Simulate JQube Independent Verification Success (VERIFICATION_PASSED)
    pass_feedback = VerificationFeedback(
        feedback_id="fb-e2e-02",
        idempotency_key="idem-e2e-02",
        workflow_id=wf_id,
        finding_id="find-e2e-sqli",
        generation_id=revised_gen_id,
        patch_hash=revised_patch_hash,
        base_commit_sha="commit-e2e-base",
        verification_attempt_id="v-att-e2e-2",
        verification_status=VerificationStatus.PASSED,
        feedback_category=FeedbackCategory.VERIFICATION_PASSED,
        summary="Independent build, Semgrep, and regression test verification passed completely.",
        created_at="2026-11-15T01:05:00Z"
    )

    decision_2 = await RemediationController.process_feedback(
        workflow_id=wf_id,
        feedback=pass_feedback
    )

    # Step 7: Verify Non-Code Verification Outcome
    assert decision_2.remediation_status == RemediationState.VERIFICATION_PASSED_REPORTED
    assert decision_2.action_taken == "VERIFICATION_CONFIRMED"
    assert decision_2.blocking is False
    assert decision_2.candidate_patch_result is None
    assert ctx.remediation_status == RemediationState.VERIFICATION_PASSED_REPORTED

    # Step 8: Strict Workspace Immutability Verification
    post_hashes = hash_workspace_files(spring_boot_repo)
    assert pre_hashes == post_hashes
    for rel_path, h in pre_hashes.items():
        assert (spring_boot_repo / rel_path).exists()
        assert hashlib.sha256((spring_boot_repo / rel_path).read_bytes()).hexdigest() == h

@pytest.mark.asyncio
async def test_e2e_regression_test_failure_remediation(spring_boot_repo: Path):
    pre_hashes = hash_workspace_files(spring_boot_repo)

    finding = FindingContext(
        finding_id="find-e2e-reg",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/main/java/net/jqube/UserRepository.java",
        line_number=9
    )
    wf_req = WorkflowRequest(
        workspace_path=str(spring_boot_repo),
        finding=finding,
        commit_sha="commit-e2e-base",
        model_provider="heuristic"
    )
    wf_res = await AgentWorkflowOrchestrator.run_workflow(wf_req)
    initial_patch = await PatchGenerationEngine.generate_for_workflow(
        workflow_id=wf_res.workflow_id,
        model_provider="heuristic"
    )

    # Feedback: Regression test broken by fix
    test_feedback = VerificationFeedback(
        feedback_id="fb-reg-01",
        idempotency_key="idem-reg-01",
        workflow_id=wf_res.workflow_id,
        finding_id="find-e2e-reg",
        generation_id=initial_patch.generation_id,
        patch_hash=initial_patch.patch_hash,
        base_commit_sha="commit-e2e-base",
        verification_attempt_id="v-att-reg-1",
        verification_status=VerificationStatus.FAILED,
        feedback_category=FeedbackCategory.REGRESSION_TEST_FAILURE,
        summary="Regression test UserRepositoryTest.testFindUser failed with NullPointerException",
        created_at="2026-11-15T01:10:00Z",
        failure_context=FailureContext(
            test_name="testFindUser",
            test_class="UserRepositoryTest",
            message="NullPointerException on connection.prepareStatement",
            affected_file="src/test/java/net/jqube/UserRepositoryTest.java"
        ),
        affected_files=["src/test/java/net/jqube/UserRepositoryTest.java"]
    )

    decision = await RemediationController.process_feedback(
        workflow_id=wf_res.workflow_id,
        feedback=test_feedback,
        model_provider="heuristic"
    )

    assert decision.remediation_status == RemediationState.READY_FOR_VERIFICATION
    assert decision.candidate_patch_result is not None
    assert decision.candidate_patch_result.patch_hash != initial_patch.patch_hash

    # Immutability Check
    assert hash_workspace_files(spring_boot_repo) == pre_hashes


@pytest.mark.asyncio
async def test_pnpm_lockfile_full_content_preservation_and_pm_detection(tmp_path: Path):
    """
    Critical regression test:
    Verify that remediating postcss in pnpm-lock.yaml preserves the full file (all 6,000+ lines),
    surgically updates only the vulnerable version, and does NOT truncate the file down to 2 lines.
    """
    from app.agents.providers.heuristic_provider import HeuristicAIProvider
    from app.schemas.remediation import PatchGenerationRequest
    from app.schemas.analysis import FindingContext, RepoContext

    # Create simulated multi-line pnpm-lock.yaml (e.g. 100+ package blocks simulating 6,600 lines)
    lines = ["lockfileVersion: '6.0'", "settings:", "  autoInstallPeers: true", "importers:", "  .:", "    devDependencies:"]
    for i in range(50):
        lines.append(f"      dep-{i}:")
        lines.append(f"        specifier: ^{i}.0.0")
        lines.append(f"        version: {i}.0.1")
    lines.extend([
        "      postcss:",
        "        specifier: ^8.5",
        "        version: 8.5.6",
    ])
    for i in range(50, 100):
        lines.append(f"      dep-{i}:")
        lines.append(f"        specifier: ^{i}.0.0")
        lines.append(f"        version: {i}.0.1")

    pnpm_lock_full = "\n".join(lines)
    orig_line_count = len(lines)

    req = PatchGenerationRequest(
        finding=FindingContext(
            finding_id="find-pnpm-cve",
            rule_id="CVE-2026-69153",
            title="Fix postcss: PostCSS: Information disclosure via crafted sourceMappingURL",
            description="The vulnerability CVE-2026-69153 affects PostCSS versions prior to 8.5.19. Upgrading to 8.5.19 resolves this issue.",
            severity="MEDIUM",
            file_path="app/pnpm-lock.yaml",
            cve="CVE-2026-69153"
        ),
        repo=RepoContext(repo_name=str(tmp_path)),
        file_content=pnpm_lock_full
    )

    provider = HeuristicAIProvider()
    resp = await provider.generate_patch(req)

    assert resp.patched_code is not None
    # Crucial assertion: Line count must be preserved! File must not be truncated to 2 lines!
    patched_line_count = len(resp.patched_code.splitlines())
    assert patched_line_count >= orig_line_count - 1 and patched_line_count <= orig_line_count + 1
    assert "version: 8.5.19" in resp.patched_code
    assert "dep-0" in resp.patched_code
    assert "dep-99" in resp.patched_code
    assert resp.unified_diff.startswith("--- a/app/pnpm-lock.yaml")


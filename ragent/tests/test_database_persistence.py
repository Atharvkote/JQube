import pytest
from pathlib import Path
from app.workflow.context import WorkflowContext, WorkflowStateManager
from app.database.connection import init_db
from app.database.repository import DatabaseWorkflowRepository
from app.schemas.workflow import (
    WorkflowRequest, WorkflowStatus, RemediationPlan,
    ImplementationStep, OperationType, StageName, StageStatus
)
from app.schemas.analysis import FindingContext
from app.schemas.generation import PatchGenerationResult, GenerationStatus
from app.schemas.review import PatchReviewResult, PatchReviewStatus
from app.schemas.verification_feedback import (
    VerificationFeedback, VerificationStatus, FeedbackCategory, RemediationDecision, RemediationState
)

@pytest.fixture(autouse=True)
def setup_db():
    init_db()
    WorkflowStateManager.clear()
    DatabaseWorkflowRepository.clear_all()
    yield
    WorkflowStateManager.clear()
    DatabaseWorkflowRepository.clear_all()

def test_workflow_database_persistence_and_recovery(tmp_path: Path):
    finding = FindingContext(
        finding_id="f-db-1",
        rule_id="java.sql.sqli",
        title="SQL Injection",
        severity="HIGH",
        file_path="src/Main.java"
    )
    req = WorkflowRequest(
        workspace_path=str(tmp_path),
        finding=finding,
        workflow_id="wf-db-persist-01"
    )

    ctx = WorkflowContext("wf-db-persist-01", req, tmp_path)
    ctx.start_stage(StageName.REQUEST_INTAKE)
    ctx.complete_stage(StageName.REQUEST_INTAKE, StageStatus.COMPLETED)
    ctx.remediation_plan = RemediationPlan(
        plan_id="p-db-1",
        workflow_id="wf-db-persist-01",
        finding_id="f-db-1",
        objective="Fix SQLi",
        root_cause_summary="String concat",
        proposed_strategy="PreparedStatement",
        implementation_steps=[
            ImplementationStep(
                step_id="step-1",
                description="Refactor query",
                target_file="src/Main.java",
                operation_type=OperationType.MODIFY_EXISTING_METHOD,
                rationale="Security fix",
                expected_change="Use PreparedStatement",
                risk_level="LOW"
            )
        ],
        target_files=["src/Main.java"],
        expected_behavior="Secure query"
    )
    ctx.patch_generation_result = PatchGenerationResult(
        generation_id="gen-db-1",
        execution_id="exec-db-1",
        workflow_id="wf-db-persist-01",
        finding_id="f-db-1",
        generation_status=GenerationStatus.COMPLETED,
        patch_hash="dbhash123",
        created_at="2026-11-15T00:00:00Z"
    )
    ctx.latest_review = PatchReviewResult(
        review_id="rev-db-1",
        workflow_id="wf-db-persist-01",
        generation_id="gen-db-1",
        finding_id="f-db-1",
        patch_hash="dbhash123",
        review_status=PatchReviewStatus.APPROVED_FOR_VERIFICATION,
        review_round=1,
        created_at="2026-11-15T00:00:00Z"
    )

    # Register workflow (saves to DB and memory)
    WorkflowStateManager.register(ctx)

    # Clear in-memory cache to simulate server restart or separate API worker
    WorkflowStateManager._registry.clear()
    assert "wf-db-persist-01" not in WorkflowStateManager._registry

    # Load from DB via WorkflowStateManager.get
    recovered = WorkflowStateManager.get("wf-db-persist-01")
    assert recovered is not None
    assert recovered.workflow_id == "wf-db-persist-01"
    assert recovered.remediation_plan is not None
    assert recovered.remediation_plan.plan_id == "p-db-1"
    assert recovered.patch_generation_result is not None
    assert recovered.patch_generation_result.patch_hash == "dbhash123"
    assert recovered.latest_review is not None
    assert recovered.latest_review.review_status == PatchReviewStatus.APPROVED_FOR_VERIFICATION
    assert len(recovered.stage_results) == 1
    assert recovered.stage_results[0].stage_name == StageName.REQUEST_INTAKE

def test_feedback_persistence_and_idempotency():
    fb = VerificationFeedback(
        feedback_id="fb-persist-1",
        idempotency_key="idem-key-persist-1",
        workflow_id="wf-db-persist-02",
        finding_id="f-db-1",
        generation_id="gen-db-1",
        patch_hash="dbhash123",
        verification_attempt_id="v-att-db-1",
        verification_status=VerificationStatus.PASSED,
        feedback_category=FeedbackCategory.VERIFICATION_PASSED,
        summary="Clean rescan verified",
        created_at="2026-11-15T00:00:00Z"
    )
    decision = RemediationDecision(
        workflow_id="wf-db-persist-02",
        feedback_id="fb-persist-1",
        attempt_number=1,
        max_attempts=3,
        remediation_status=RemediationState.VERIFICATION_PASSED_REPORTED,
        action_taken="ACCEPTED",
        blocking=False,
        notes="Verified clean"
    )

    # Save to DB
    saved_first = DatabaseWorkflowRepository.save_feedback(fb, decision)
    assert saved_first is True

    # Duplicate submission with same idempotency key should be rejected
    saved_second = DatabaseWorkflowRepository.save_feedback(fb, decision)
    assert saved_second is False

    # Retrieve by idempotency key
    retrieved = DatabaseWorkflowRepository.get_feedback_by_idempotency_key("idem-key-persist-1")
    assert retrieved is not None
    assert retrieved.feedback_id == "fb-persist-1"

def test_audit_event_recording():
    eid = DatabaseWorkflowRepository.record_audit_event(
        workflow_id="wf-audit-01",
        event_type="PATCH_GENERATED",
        details={"patch_hash": "hash-audit-1", "generator": "ollama"}
    )
    assert eid.startswith("evt-")

    events = DatabaseWorkflowRepository.get_audit_events("wf-audit-01")
    assert len(events) == 1
    assert events[0]["event_type"] == "PATCH_GENERATED"
    assert events[0]["details"]["patch_hash"] == "hash-audit-1"

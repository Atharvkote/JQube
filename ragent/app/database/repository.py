import json
import logging
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Optional, List, Dict, Any

from sqlalchemy.orm import Session
from .connection import SessionLocal, init_db
from .models import (
    WorkflowModel, StageModel, PatchArtifactModel,
    ReviewResultModel, VerificationFeedbackModel, AuditEventModel
)
from ..schemas.workflow import (
    WorkflowRequest, WorkflowStatus, StageResult, StageName,
    StageStatus, RemediationPlan, PlanValidationResult, ExecutionRequest
)
from ..schemas.analysis import AnalysisResponse
from ..schemas.generation import PatchGenerationResult
from ..schemas.review import PatchReviewResult
from ..schemas.verification_feedback import VerificationFeedback, RemediationDecision

logger = logging.getLogger("ragent.database.repository")

class DatabaseWorkflowRepository:
    """
    Durable persistence repository implementing transactional operations
    for workflows, patches, reviews, verification feedbacks, and audit events.
    """

    @classmethod
    def save_workflow(cls, ctx) -> bool:
        """Persists or updates the complete WorkflowContext state into the database."""
        session: Session = SessionLocal()
        try:
            now_iso = datetime.now(timezone.utc).isoformat()
            
            # Serialize child objects
            request_json = ctx.request.model_dump_json() if hasattr(ctx.request, "model_dump_json") else json.dumps(ctx.request)
            vuln_json = ctx.vulnerability_analysis.model_dump_json() if ctx.vulnerability_analysis else None
            plan_json = ctx.remediation_plan.model_dump_json() if ctx.remediation_plan else None
            plan_val_json = ctx.plan_validation.model_dump_json() if ctx.plan_validation else None
            exec_req_json = ctx.execution_request.model_dump_json() if ctx.execution_request else None
            patch_json = ctx.patch_generation_result.model_dump_json() if ctx.patch_generation_result else None
            review_json = ctx.latest_review.model_dump_json() if ctx.latest_review else None

            wf_rec = session.query(WorkflowModel).filter(WorkflowModel.workflow_id == ctx.workflow_id).first()
            if not wf_rec:
                wf_rec = WorkflowModel(
                    workflow_id=ctx.workflow_id,
                    finding_id=ctx.request.finding.finding_id or ctx.request.finding.rule_id or "unknown",
                    repository_path=str(ctx.workspace_root).replace("\\", "/"),
                    commit_sha=ctx.request.commit_sha,
                    repository_id=ctx.request.repository_id,
                    status=ctx.status.value if hasattr(ctx.status, "value") else str(ctx.status),
                    model_provider=ctx.request.model_provider,
                    request_json=request_json,
                    vulnerability_analysis_json=vuln_json,
                    remediation_plan_json=plan_json,
                    plan_validation_json=plan_val_json,
                    execution_request_json=exec_req_json,
                    patch_result_json=patch_json,
                    latest_review_json=review_json,
                    warnings_json=json.dumps(ctx.warnings),
                    errors_json=json.dumps(ctx.errors),
                    created_at=ctx.created_at,
                    updated_at=now_iso,
                    completed_at=ctx.completed_at
                )
                session.add(wf_rec)
            else:
                wf_rec.status = ctx.status.value if hasattr(ctx.status, "value") else str(ctx.status)
                wf_rec.vulnerability_analysis_json = vuln_json
                wf_rec.remediation_plan_json = plan_json
                wf_rec.plan_validation_json = plan_val_json
                wf_rec.execution_request_json = exec_req_json
                wf_rec.patch_result_json = patch_json
                wf_rec.latest_review_json = review_json
                wf_rec.warnings_json = json.dumps(ctx.warnings)
                wf_rec.errors_json = json.dumps(ctx.errors)
                wf_rec.updated_at = now_iso
                wf_rec.completed_at = ctx.completed_at

            # Synchronize stages
            session.query(StageModel).filter(StageModel.workflow_id == ctx.workflow_id).delete()
            for s in ctx.stage_results:
                stage_rec = StageModel(
                    workflow_id=ctx.workflow_id,
                    stage_name=s.stage_name.value if hasattr(s.stage_name, "value") else str(s.stage_name),
                    status=s.status.value if hasattr(s.status, "value") else str(s.status),
                    started_at=s.started_at,
                    completed_at=s.completed_at,
                    duration_ms=s.duration_ms,
                    retryable=s.retryable,
                    warnings_json=json.dumps(s.warnings),
                    errors_json=json.dumps(s.errors),
                    output_summary_json=json.dumps(s.output_summary) if s.output_summary else None
                )
                session.add(stage_rec)

            # Persist patch artifact if present
            if ctx.patch_generation_result:
                p = ctx.patch_generation_result
                p_rec = session.query(PatchArtifactModel).filter(PatchArtifactModel.generation_id == p.generation_id).first()
                if not p_rec:
                    p_rec = PatchArtifactModel(
                        generation_id=p.generation_id,
                        workflow_id=ctx.workflow_id,
                        execution_id=p.execution_id,
                        finding_id=p.finding_id,
                        base_commit_sha=p.base_commit_sha,
                        patch_hash=p.patch_hash,
                        status=p.generation_status.value if hasattr(p.generation_status, "value") else str(p.generation_status),
                        model_provider=getattr(p, "model_provider", None),
                        patch_json=p.model_dump_json() if hasattr(p, "model_dump_json") else json.dumps(p),
                        created_at=p.created_at
                    )
                    session.add(p_rec)

            # Persist review result if present
            if ctx.latest_review:
                r = ctx.latest_review
                r_rec = session.query(ReviewResultModel).filter(ReviewResultModel.review_id == r.review_id).first()
                if not r_rec:
                    r_rec = ReviewResultModel(
                        review_id=r.review_id,
                        workflow_id=ctx.workflow_id,
                        generation_id=r.generation_id,
                        patch_hash=r.patch_hash,
                        review_status=r.review_status.value if hasattr(r.review_status, "value") else str(r.review_status),
                        review_round=r.review_round,
                        review_json=r.model_dump_json() if hasattr(r, "model_dump_json") else json.dumps(r),
                        created_at=r.created_at
                    )
                    session.add(r_rec)

            session.commit()
            return True
        except Exception as e:
            session.rollback()
            logger.error(f"Failed to persist workflow '{getattr(ctx, 'workflow_id', 'unknown')}': {e}")
            return False
        finally:
            session.close()

    @classmethod
    def get_workflow(cls, workflow_id: str):
        """Loads and reconstructs a WorkflowContext from the database."""
        session: Session = SessionLocal()
        try:
            wf_rec = session.query(WorkflowModel).filter(WorkflowModel.workflow_id == workflow_id).first()
            if not wf_rec:
                return None

            from ..workflow.context import WorkflowContext

            req_data = json.loads(wf_rec.request_json)
            req = WorkflowRequest.model_validate(req_data)
            workspace_root = Path(wf_rec.repository_path)

            ctx = WorkflowContext(workflow_id=wf_rec.workflow_id, request=req, workspace_root=workspace_root)
            ctx.status = WorkflowStatus(wf_rec.status)
            ctx.created_at = wf_rec.created_at
            ctx.completed_at = wf_rec.completed_at

            if wf_rec.vulnerability_analysis_json:
                ctx.vulnerability_analysis = AnalysisResponse.model_validate_json(wf_rec.vulnerability_analysis_json)
            if wf_rec.remediation_plan_json:
                ctx.remediation_plan = RemediationPlan.model_validate_json(wf_rec.remediation_plan_json)
            if wf_rec.plan_validation_json:
                ctx.plan_validation = PlanValidationResult.model_validate_json(wf_rec.plan_validation_json)
            if wf_rec.execution_request_json:
                ctx.execution_request = ExecutionRequest.model_validate_json(wf_rec.execution_request_json)
            if wf_rec.patch_result_json:
                ctx.patch_generation_result = PatchGenerationResult.model_validate_json(wf_rec.patch_result_json)
            if wf_rec.latest_review_json:
                ctx.latest_review = PatchReviewResult.model_validate_json(wf_rec.latest_review_json)

            if wf_rec.warnings_json:
                ctx.warnings = json.loads(wf_rec.warnings_json)
            if wf_rec.errors_json:
                ctx.errors = json.loads(wf_rec.errors_json)

            # Reconstruct stage results
            stages = session.query(StageModel).filter(StageModel.workflow_id == workflow_id).order_by(StageModel.id).all()
            for s in stages:
                sr = StageResult(
                    stage_name=StageName(s.stage_name),
                    status=StageStatus(s.status),
                    started_at=s.started_at,
                    completed_at=s.completed_at,
                    duration_ms=s.duration_ms,
                    warnings=json.loads(s.warnings_json) if s.warnings_json else [],
                    errors=json.loads(s.errors_json) if s.errors_json else [],
                    retryable=s.retryable,
                    output_summary=json.loads(s.output_summary_json) if s.output_summary_json else None
                )
                ctx.stage_results.append(sr)

            return ctx
        except Exception as e:
            logger.error(f"Error loading workflow '{workflow_id}' from database: {e}")
            return None
        finally:
            session.close()

    @classmethod
    def save_feedback(cls, feedback: VerificationFeedback, decision: Optional[RemediationDecision] = None) -> bool:
        """Saves verification feedback and decision with unique idempotency guarantee."""
        session: Session = SessionLocal()
        try:
            fb_rec = session.query(VerificationFeedbackModel).filter(
                VerificationFeedbackModel.idempotency_key == feedback.idempotency_key
            ).first()
            if fb_rec:
                # Already processed
                return False

            fb_rec = VerificationFeedbackModel(
                feedback_id=feedback.feedback_id,
                idempotency_key=feedback.idempotency_key,
                workflow_id=feedback.workflow_id,
                finding_id=feedback.finding_id,
                generation_id=feedback.generation_id,
                patch_hash=feedback.patch_hash,
                verification_status=feedback.verification_status.value if hasattr(feedback.verification_status, "value") else str(feedback.verification_status),
                feedback_category=feedback.feedback_category.value if hasattr(feedback.feedback_category, "value") else str(feedback.feedback_category),
                feedback_json=feedback.model_dump_json() if hasattr(feedback, "model_dump_json") else json.dumps(feedback),
                decision_json=decision.model_dump_json() if decision and hasattr(decision, "model_dump_json") else (json.dumps(decision) if decision else None),
                created_at=feedback.created_at
            )
            session.add(fb_rec)
            session.commit()
            return True
        except Exception as e:
            session.rollback()
            logger.error(f"Failed to persist feedback '{feedback.feedback_id}': {e}")
            return False
        finally:
            session.close()

    @classmethod
    def get_feedback_by_idempotency_key(cls, key: str) -> Optional[VerificationFeedback]:
        session: Session = SessionLocal()
        try:
            rec = session.query(VerificationFeedbackModel).filter(VerificationFeedbackModel.idempotency_key == key).first()
            if rec:
                return VerificationFeedback.model_validate_json(rec.feedback_json)
            return None
        finally:
            session.close()

    @classmethod
    def get_feedback_history(cls, workflow_id: str) -> List[VerificationFeedback]:
        session: Session = SessionLocal()
        try:
            recs = session.query(VerificationFeedbackModel).filter(
                VerificationFeedbackModel.workflow_id == workflow_id
            ).order_by(VerificationFeedbackModel.created_at).all()
            return [VerificationFeedback.model_validate_json(r.feedback_json) for r in recs]
        finally:
            session.close()

    @classmethod
    def record_audit_event(cls, workflow_id: str, event_type: str, details: Dict[str, Any]) -> str:
        session: Session = SessionLocal()
        try:
            event_id = f"evt-{uuid.uuid4().hex[:12]}"
            now_iso = datetime.now(timezone.utc).isoformat()
            evt = AuditEventModel(
                event_id=event_id,
                workflow_id=workflow_id,
                event_type=event_type,
                details_json=json.dumps(details),
                created_at=now_iso
            )
            session.add(evt)
            session.commit()
            return event_id
        except Exception as e:
            session.rollback()
            logger.error(f"Failed to record audit event for '{workflow_id}': {e}")
            return ""
        finally:
            session.close()

    @classmethod
    def get_audit_events(cls, workflow_id: str) -> List[Dict[str, Any]]:
        session: Session = SessionLocal()
        try:
            recs = session.query(AuditEventModel).filter(
                AuditEventModel.workflow_id == workflow_id
            ).order_by(AuditEventModel.created_at).all()
            return [
                {
                    "event_id": r.event_id,
                    "workflow_id": r.workflow_id,
                    "event_type": r.event_type,
                    "details": json.loads(r.details_json) if r.details_json else {},
                    "created_at": r.created_at
                }
                for r in recs
            ]
        finally:
            session.close()

    @classmethod
    def cleanup_expired_workflows(cls, retention_days: int = 30) -> int:
        session: Session = SessionLocal()
        try:
            cutoff = (datetime.now(timezone.utc) - timedelta(days=retention_days)).isoformat()
            deleted = session.query(WorkflowModel).filter(WorkflowModel.created_at < cutoff).delete()
            session.commit()
            return deleted
        except Exception as e:
            session.rollback()
            logger.error(f"Error during expired workflow cleanup: {e}")
            return 0
        finally:
            session.close()

    @classmethod
    def clear_all(cls):
        """Used in test fixtures for clean isolated state."""
        session: Session = SessionLocal()
        try:
            session.query(AuditEventModel).delete()
            session.query(VerificationFeedbackModel).delete()
            session.query(ReviewResultModel).delete()
            session.query(PatchArtifactModel).delete()
            session.query(StageModel).delete()
            session.query(WorkflowModel).delete()
            session.commit()
        except Exception as e:
            session.rollback()
        finally:
            session.close()

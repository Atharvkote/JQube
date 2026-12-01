from typing import Optional
from fastapi import APIRouter, HTTPException
from ..schemas.workflow import WorkflowRequest, WorkflowResult, WorkflowStatus
from ..schemas.generation import PatchGenerationResult, PatchGenerationApiRequest
from ..schemas.review import PatchReviewResult, ReviewPatchApiRequest
from ..workflow.orchestrator import AgentWorkflowOrchestrator
from ..workflow.context import WorkflowStateManager
from ..generation.engine import PatchGenerationEngine
from ..review.review_engine import PatchReviewEngine
from ..schemas.verification_feedback import (
    VerificationFeedback,
    RemediationDecision,
    RemediationStatusResponse,
    RemediationHistoryResponse
)
from ..verification import RemediationController, FeedbackValidationError

router = APIRouter(prefix="/api/v1/workflows", tags=["Agent Workflow Orchestrator"])

@router.post("/remediation/pipeline", response_model=WorkflowResult)
async def execute_full_remediation_pipeline(request: WorkflowRequest):
    """
    Executes the complete end-to-end remediation pipeline in one coordinated call:
    Intake -> Context -> Analysis -> Planning -> Plan Validation ->
    Multi-File Change Planning -> AI Patch Generation -> Deterministic Validation ->
    Independent Review -> Bounded Self-Correction -> Final Artifact Preparation.
    """
    try:
        pipeline_req = request.model_copy(deep=True)
        pipeline_req.auto_remediate = True
        return await AgentWorkflowOrchestrator.run_workflow(pipeline_req)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Full remediation pipeline orchestration error: {str(e)}"
        )

@router.post("/remediation", response_model=WorkflowResult)
async def execute_remediation_workflow(request: WorkflowRequest):
    try:
        return await AgentWorkflowOrchestrator.run_workflow(request)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Remediation workflow orchestration error: {str(e)}"
        )

@router.get("/{workflow_id}", response_model=WorkflowResult)
async def get_workflow_status(workflow_id: str):
    ctx = WorkflowStateManager.get(workflow_id)
    if not ctx:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow '{workflow_id}' not found in active or recent state registry."
        )
    return AgentWorkflowOrchestrator._build_result(ctx)

@router.post("/{workflow_id}/cancel")
async def cancel_workflow(workflow_id: str):
    cancelled = WorkflowStateManager.cancel(workflow_id)
    if not cancelled:
        ctx = WorkflowStateManager.get(workflow_id)
        if not ctx:
            raise HTTPException(
                status_code=404,
                detail=f"Workflow '{workflow_id}' not found."
            )
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Workflow '{workflow_id}' is in terminal state '{ctx.status.value}' and cannot be cancelled."
            )
    return {
        "workflow_id": workflow_id,
        "status": "CANCELLED",
        "message": "Workflow execution cancelled successfully."
    }

@router.post("/{workflow_id}/generate-patch", response_model=PatchGenerationResult)
async def generate_patch_for_workflow(
    workflow_id: str,
    request: Optional[PatchGenerationApiRequest] = None
):
    ctx = WorkflowStateManager.get(workflow_id)
    if not ctx:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow '{workflow_id}' not found in active or recent state registry."
        )

    req = request or PatchGenerationApiRequest()
    if not ctx.execution_request and not req.execution_request:
        raise HTTPException(
            status_code=400,
            detail=f"Workflow '{workflow_id}' has not produced an ExecutionRequest yet."
        )

    if ctx.status == WorkflowStatus.BLOCKED:
        raise HTTPException(
            status_code=400,
            detail=f"Workflow '{workflow_id}' is BLOCKED and cannot generate patch."
        )

    try:
        max_retries = req.max_retries
        model_provider = req.model_provider or ctx.request.model_provider
        force = req.force_regenerate

        return await PatchGenerationEngine.generate_for_workflow(
            workflow_id=workflow_id,
            max_retries=max_retries,
            model_provider=model_provider,
            force_regenerate=force
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Patch generation error for workflow '{workflow_id}': {str(e)}"
        )

@router.post("/{workflow_id}/review-patch", response_model=PatchReviewResult)
async def review_patch_for_workflow(
    workflow_id: str,
    request: Optional[ReviewPatchApiRequest] = None
):
    ctx = WorkflowStateManager.get(workflow_id)
    if not ctx:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow '{workflow_id}' not found in active or recent state registry."
        )

    req = request or ReviewPatchApiRequest()
    try:
        return await PatchReviewEngine.review_patch(
            workflow_id=workflow_id,
            max_correction_rounds=req.max_correction_rounds,
            model_provider=req.model_provider,
            strict_policy=req.strict_policy
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Patch review error for workflow '{workflow_id}': {str(e)}"
        )

@router.get("/{workflow_id}/reviews")
async def get_workflow_reviews(workflow_id: str):
    ctx = WorkflowStateManager.get(workflow_id)
    if not ctx:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow '{workflow_id}' not found in active or recent state registry."
        )

    history = getattr(ctx, "review_history", []) or []
    return {
        "workflow_id": workflow_id,
        "total_reviews": len(history),
        "latest_review": ctx.latest_review,
        "review_history": history
    }

@router.post("/{workflow_id}/verification-feedback", response_model=RemediationDecision)
async def process_verification_feedback(
    workflow_id: str,
    feedback: VerificationFeedback
):
    try:
        return await RemediationController.process_feedback(workflow_id, feedback)
    except FeedbackValidationError as fve:
        if fve.code == "WORKFLOW_NOT_FOUND":
            raise HTTPException(status_code=404, detail=fve.message)
        raise HTTPException(status_code=400, detail=f"[{fve.code}] {fve.message}")
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Verification feedback processing error: {str(e)}"
        )

@router.get("/{workflow_id}/remediation-status", response_model=RemediationStatusResponse)
async def get_remediation_status(workflow_id: str):
    try:
        return RemediationController.get_remediation_status(workflow_id)
    except FeedbackValidationError as fve:
        if fve.code == "WORKFLOW_NOT_FOUND":
            raise HTTPException(status_code=404, detail=fve.message)
        raise HTTPException(status_code=400, detail=fve.message)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving remediation status: {str(e)}"
        )

@router.get("/{workflow_id}/remediation-history", response_model=RemediationHistoryResponse)
async def get_remediation_history(workflow_id: str):
    try:
        return RemediationController.get_remediation_history(workflow_id)
    except FeedbackValidationError as fve:
        if fve.code == "WORKFLOW_NOT_FOUND":
            raise HTTPException(status_code=404, detail=fve.message)
        raise HTTPException(status_code=400, detail=fve.message)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving remediation history: {str(e)}"
        )

@router.post("/{workflow_id}/cancel-remediation")
async def cancel_remediation_workflow(workflow_id: str):
    ctx = WorkflowStateManager.get(workflow_id)
    if not ctx:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow '{workflow_id}' not found."
        )
    cancelled = RemediationController.cancel_remediation(workflow_id)
    if not cancelled:
        status = getattr(ctx, "remediation_status", None)
        raise HTTPException(
            status_code=400,
            detail=f"Workflow '{workflow_id}' cannot be cancelled in state '{status.value if status else 'UNKNOWN'}'."
        )
    return {
        "workflow_id": workflow_id,
        "status": "CANCELLED",
        "message": "Remediation loop cancelled successfully."
    }

@router.get("/{workflow_id}/artifacts")
async def get_workflow_artifacts(workflow_id: str):
    """
    Returns candidate patch artifacts, unified diffs, changed files,
    and associated independent review outcomes for a workflow.
    """
    ctx = WorkflowStateManager.get(workflow_id)
    if not ctx:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow '{workflow_id}' not found."
        )

    patch_dict = ctx.patch_generation_result.model_dump() if ctx.patch_generation_result else None
    review_dict = ctx.latest_review.model_dump() if ctx.latest_review else None

    diff_available = False
    unified_diffs = []
    if ctx.patch_generation_result and ctx.patch_generation_result.generated_file_changes:
        unified_diffs = [fc.unified_diff for fc in ctx.patch_generation_result.generated_file_changes if fc.unified_diff]
        diff_available = len(unified_diffs) > 0

    return {
        "workflow_id": workflow_id,
        "status": ctx.status.value if hasattr(ctx.status, "value") else str(ctx.status),
        "patch_generation_result": patch_dict,
        "latest_review": review_dict,
        "diff_available": diff_available,
        "unified_diffs": unified_diffs
    }

@router.get("/{workflow_id}/audit-trail")
async def get_workflow_audit_trail(workflow_id: str):
    """
    Returns the persistent, chronological audit event trail for a workflow.
    """
    from ..database.repository import DatabaseWorkflowRepository
    events = DatabaseWorkflowRepository.get_audit_events(workflow_id)
    return {
        "workflow_id": workflow_id,
        "total_events": len(events),
        "audit_events": events
    }





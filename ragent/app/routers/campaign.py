from typing import Optional, Dict, Any, List
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from ..schemas.campaign_analysis import CampaignAnalysisRequest, CampaignAnalysisResponse
from ..schemas.campaign_plan import UnifiedCampaignPlan
from ..generation.campaign_generator import CampaignGenerationResult
from ..workflow.campaign_orchestrator import CampaignOrchestrator, CampaignStateManager
from ..context.engine import RepositoryContextEngine

router = APIRouter(prefix="/api/v1/campaigns", tags=["Repository Remediation Campaigns"])

class CampaignPlanRequest(BaseModel):
    campaign_id: str
    workspace_path: str
    findings: List[Dict[str, Any]]
    commit_sha: Optional[str] = None

class CampaignGenerateRequest(BaseModel):
    campaign_id: str
    workspace_path: str
    findings: Optional[List[Dict[str, Any]]] = None
    commit_sha: Optional[str] = None
    model_provider: Optional[str] = None

class CampaignFeedbackRequest(BaseModel):
    campaign_id: str
    verification_report: Dict[str, Any]
    max_attempts: int = 3
    model_provider: Optional[str] = None

@router.post("/analyze", response_model=CampaignAnalysisResponse)
async def analyze_campaign(req: CampaignAnalysisRequest):
    """
    Performs repository intelligence, finding normalization, root-cause analysis,
    and cross-finding correlation for multiple security findings.
    """
    try:
        return await CampaignOrchestrator.analyze_campaign(
            campaign_id=req.campaign_id,
            workspace_path=req.workspace_path,
            findings=req.findings,
            commit_sha=req.commit_sha
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Campaign analysis error: {str(e)}")

@router.post("/plan", response_model=UnifiedCampaignPlan)
async def plan_campaign(req: CampaignPlanRequest):
    """
    Generates a unified, dependency-ordered, risk-classified remediation plan
    addressing all selected findings in the campaign.
    """
    try:
        return await CampaignOrchestrator.plan_campaign(
            campaign_id=req.campaign_id,
            workspace_path=req.workspace_path,
            findings=req.findings,
            commit_sha=req.commit_sha
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Campaign planning error: {str(e)}")

@router.post("/generate", response_model=CampaignGenerationResult)
async def generate_campaign_patches(req: CampaignGenerateRequest):
    """
    Generates coordinated multi-file source, configuration, and test patches,
    performs conflict detection, and returns an atomic patch set.
    """
    try:
        return await CampaignOrchestrator.generate_campaign_patches(
            campaign_id=req.campaign_id,
            workspace_path=req.workspace_path,
            findings=req.findings,
            commit_sha=req.commit_sha,
            model_provider=req.model_provider
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Campaign patch generation error: {str(e)}")

@router.post("/correct")
async def process_verification_feedback(req: CampaignFeedbackRequest):
    """
    Consumes scanner verification feedback, diagnoses failures, and performs
    bounded self-correction up to max_attempts.
    """
    try:
        return await CampaignOrchestrator.process_verification_feedback(
            campaign_id=req.campaign_id,
            verification_report=req.verification_report,
            max_attempts=req.max_attempts,
            model_provider=req.model_provider
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Campaign self-correction error: {str(e)}")

@router.get("/{campaign_id}/status")
async def get_campaign_status(campaign_id: str):
    """
    Retrieves the current execution status, plan, generation results,
    and verification history for a campaign.
    """
    ctx = CampaignStateManager.get(campaign_id)
    if not ctx:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found.")
    return {
        "campaign_id": ctx.campaign_id,
        "status": ctx.status,
        "commit_sha": ctx.commit_sha,
        "fingerprint": ctx.fingerprint.model_dump() if ctx.fingerprint else None,
        "has_analysis": ctx.analysis is not None,
        "has_plan": ctx.plan is not None,
        "has_generation": ctx.generation_result is not None,
        "patch_set_hash": ctx.generation_result.patch_set_hash if ctx.generation_result else None,
        "correction_count": ctx.correction_count,
        "created_at": ctx.created_at,
        "updated_at": ctx.updated_at
    }

# Repository Intelligence router
repo_router = APIRouter(prefix="/api/v1/repository", tags=["Repository Intelligence"])

@repo_router.get("/fingerprint")
async def get_repository_fingerprint(
    workspace_path: str = Query(..., description="Absolute path to workspace"),
    commit_sha: Optional[str] = Query(None, description="Optional commit SHA")
):
    try:
        fp = RepositoryContextEngine.get_fingerprint(workspace_path, commit_sha=commit_sha)
        return fp.model_dump() if fp else {}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Repository fingerprint error: {str(e)}")

@repo_router.get("/knowledge-graph")
async def get_repository_knowledge_graph(
    workspace_path: str = Query(..., description="Absolute path to workspace")
):
    try:
        kg = RepositoryContextEngine.get_knowledge_graph(workspace_path)
        return kg.to_dict() if kg else {}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Knowledge graph inspection error: {str(e)}")

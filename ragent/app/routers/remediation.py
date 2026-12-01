from fastapi import APIRouter, HTTPException
from ..schemas.remediation import PatchGenerationRequest, PatchGenerationResponse
from ..schemas.verification import PatchVerificationRequest, PatchVerificationResponse
from ..agents.patch_generator import PatchGeneratorAgent
from ..agents.verification_engine import VerificationEngine

router = APIRouter(prefix="/api/v1/agent", tags=["AI Remediation"])

@router.post("/generate-patch", response_model=PatchGenerationResponse)
async def generate_patch(req: PatchGenerationRequest):
    try:
        return await PatchGeneratorAgent.generate_patch(req)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Patch generation error: {str(e)}")

@router.post("/verify-patch", response_model=PatchVerificationResponse)
async def verify_patch(req: PatchVerificationRequest):
    try:
        return VerificationEngine.verify_patch(req)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Patch verification error: {str(e)}")

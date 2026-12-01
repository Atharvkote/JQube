from fastapi import APIRouter, HTTPException
from ..schemas.analysis import AnalysisRequest, AnalysisResponse
from ..agents.security_analyst import SecurityAnalystAgent

router = APIRouter(prefix="/api/v1/agent", tags=["AI Security Analysis"])

@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_finding(req: AnalysisRequest):
    try:
        return await SecurityAnalystAgent.analyze(req)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI analysis execution error: {str(e)}")

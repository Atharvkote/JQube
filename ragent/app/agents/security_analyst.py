from ..schemas.analysis import AnalysisRequest, AnalysisResponse
from .providers.factory import get_ai_provider

class SecurityAnalystAgent:

    @classmethod
    async def analyze(cls, req: AnalysisRequest) -> AnalysisResponse:
        provider = get_ai_provider(req.model_provider)
        return await provider.analyze_finding(req)

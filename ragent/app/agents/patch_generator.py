from ..schemas.remediation import PatchGenerationRequest, PatchGenerationResponse
from .providers.factory import get_ai_provider

class PatchGeneratorAgent:

    @classmethod
    async def generate_patch(cls, req: PatchGenerationRequest) -> PatchGenerationResponse:
        provider = get_ai_provider(req.model_provider)
        return await provider.generate_patch(req)

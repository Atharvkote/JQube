from abc import ABC, abstractmethod
from typing import List, Dict, Optional, Set, Any
from ...schemas.analysis import AnalysisRequest, AnalysisResponse
from ...schemas.remediation import PatchGenerationRequest, PatchGenerationResponse
from .provider_models import ModelCapability, ProviderHealthInfo

class AIProvider(ABC):

    @abstractmethod
    async def analyze_finding(self, req: AnalysisRequest) -> AnalysisResponse:
        """Analyze a security finding and produce structured threat and root-cause analysis."""
        pass

    @abstractmethod
    async def generate_patch(self, req: PatchGenerationRequest) -> PatchGenerationResponse:
        """Generate a targeted remediation patch for a finding."""
        pass

    @abstractmethod
    def is_available(self) -> bool:
        """Return True if this provider is reachable and credentialed/ready for requests."""
        pass

    @abstractmethod
    def get_provider_name(self) -> str:
        """Return human-readable provider name and configured model identifier."""
        pass

    def get_model_name(self) -> str:
        """Return the active model name used by this provider."""
        return "unknown"

    def get_capabilities(self) -> Set[ModelCapability]:
        """Return the set of capabilities supported by this provider."""
        return {ModelCapability.CODE_GENERATION, ModelCapability.STRUCTURED_JSON}

    async def chat(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        format: Optional[str] = None,
        model: Optional[str] = None,
        timeout: Optional[int] = None
    ) -> str:
        """Execute a chat completion request with system and user messages."""
        raise NotImplementedError(f"Chat completion not implemented for {self.get_provider_name()}")

    async def generate_code(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model: Optional[str] = None
    ) -> Optional[str]:
        """Generate raw source code text from prompt specifications."""
        return None

    async def health_check(self) -> ProviderHealthInfo:
        """Return connectivity, model availability, and latency status."""
        raise NotImplementedError(f"Health check not implemented for {self.get_provider_name()}")

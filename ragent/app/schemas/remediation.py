from typing import Optional, List
from pydantic import BaseModel
from .analysis import FindingContext, RepoContext

class PatchGenerationRequest(BaseModel):
    finding: FindingContext
    repo: Optional[RepoContext] = None
    instruction_override: Optional[str] = None
    model_provider: Optional[str] = None
    file_content: Optional[str] = None

class PatchGenerationResponse(BaseModel):
    patch_id: Optional[str] = None
    finding_id: Optional[str] = None
    file_path: str
    original_code: str
    patched_code: str
    unified_diff: str
    rationale: str
    description: str
    patch_hash: str
    model_provider: str
    model_version: str
    is_secret_remediation: bool = False
    secret_guidance: Optional[str] = None
    generation_timestamp: str

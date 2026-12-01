from typing import List, Optional
from pydantic import BaseModel

class CheckItem(BaseModel):
    name: str
    status: str
    message: str

class PatchVerificationRequest(BaseModel):
    file_path: str
    original_code: str
    patched_code: str
    unified_diff: str
    patch_hash: Optional[str] = None
    rule_id: Optional[str] = None
    cve: Optional[str] = None

class PatchVerificationResponse(BaseModel):
    status: str
    passed: bool
    checks: List[CheckItem]
    logs: str
    evidence_json: str
    verified_at: str

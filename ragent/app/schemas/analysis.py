from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, ConfigDict

class FindingContext(BaseModel):
    finding_id: Optional[str] = None
    rule_id: Optional[str] = None
    title: str
    description: Optional[str] = None
    severity: str = "MEDIUM"
    scanner: Optional[str] = None
    file_path: Optional[str] = None
    line_number: Optional[int] = None
    code_snippet: Optional[str] = None
    cve: Optional[str] = None
    cwe: Optional[str] = None

class RepoContext(BaseModel):
    model_config = ConfigDict(extra="allow")
    repo_name: Optional[str] = None
    language: Optional[str] = None
    commit_sha: Optional[str] = None
    branch: Optional[str] = None
    ecosystem: Optional[str] = None
    build_tool: Optional[str] = None
    working_directory: Optional[str] = None
    manifest_path: Optional[str] = None
    lockfile_path: Optional[str] = None
    is_monorepo: Optional[bool] = None
    lockfile_conflict: Optional[bool] = None
    authoritative_package_manager: Optional[str] = None

class AnalysisRequest(BaseModel):
    finding: FindingContext
    repo: Optional[RepoContext] = None
    instruction_override: Optional[str] = None
    model_provider: Optional[str] = None
    repository_context: Optional[Dict[str, Any]] = None

class AnalysisResponse(BaseModel):
    finding_id: Optional[str] = None
    affected_symbol: Optional[str] = None
    root_cause: str
    vulnerability_explanation: str
    attack_scenario: str
    technical_impact: str
    business_impact: str
    confidence_score: float = Field(default=0.95, ge=0.0, le=1.0)
    confidence_assessment: str
    recommended_fix: str
    alternative_fixes: List[str] = []
    affected_files: List[str] = []
    proposed_changes_summary: str
    regression_risks: List[str] = []
    verification_plan: List[str] = []
    references: List[str] = []
    model_used: str = "ragent-expert-v1"
    analysis_timestamp: str

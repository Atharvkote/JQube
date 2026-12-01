from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class NormalizedFinding(BaseModel):
    finding_id: str
    scanner: str = "jqube-scanner"
    rule_id: str
    vulnerability_category: str
    severity: str = "MEDIUM"
    confidence: float = 1.0
    cwe: Optional[str] = None
    cve: Optional[str] = None
    file_path: str
    start_line: int = 1
    end_line: int = 1
    code_snippet: Optional[str] = None
    data_flow: Optional[Dict[str, Any]] = None
    dependency_info: Optional[Dict[str, Any]] = None
    existing_remediation_guidance: Optional[str] = None
    commit_sha: Optional[str] = None
    raw_scanner_record: Optional[Dict[str, Any]] = None

class RootCauseAnalysisResult(BaseModel):
    finding_id: str
    status: str = "ANALYZED"  # "ANALYZED" or "NEEDS_INVESTIGATION"
    root_cause: str
    exploitability_assumptions: List[str] = Field(default_factory=list)
    affected_components: List[str] = Field(default_factory=list)
    related_finding_ids: List[str] = Field(default_factory=list)
    required_files: List[str] = Field(default_factory=list)
    existing_controls: List[str] = Field(default_factory=list)
    proposed_correction: str
    risks: List[str] = Field(default_factory=list)
    verification_strategy: str
    confidence: float = 0.95
    human_intervention_requirements: List[str] = Field(default_factory=list)

class CorrelatedFindingGroup(BaseModel):
    group_id: str
    correlation_reason: str
    root_cause_summary: str
    finding_ids: List[str]
    shared_fix_files: List[str] = Field(default_factory=list)
    remediation_strategy: str  # "SHARED_ABSTRACTION", "SHARED_MIDDLEWARE", "CENTRAL_CONFIG", "BATCH_DEPENDENCY_UPGRADE", "ISOLATED_FIX"

class CampaignAnalysisRequest(BaseModel):
    campaign_id: str
    workspace_path: str
    findings: List[Dict[str, Any]]
    commit_sha: Optional[str] = None
    model_provider: Optional[str] = None

class CampaignAnalysisResponse(BaseModel):
    campaign_id: str
    total_findings: int
    normalized_findings: List[NormalizedFinding] = Field(default_factory=list)
    root_cause_analyses: Dict[str, RootCauseAnalysisResult] = Field(default_factory=dict)
    correlated_groups: List[CorrelatedFindingGroup] = Field(default_factory=list)
    needs_investigation_count: int = 0
    shared_remediation_opportunities: List[str] = Field(default_factory=list)
    analysis_timestamp: str

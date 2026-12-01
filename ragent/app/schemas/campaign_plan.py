from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class CampaignRemediationTask(BaseModel):
    task_id: str
    title: str
    description: str
    operation_type: str  # "ADD_FILE", "MODIFY_FILE", "DELETE_FILE", "RENAME_FILE"
    target_files: List[str]
    target_symbol: Optional[str] = None
    related_finding_ids: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)
    risk: str = "MEDIUM"  # "LOW", "MEDIUM", "HIGH", "CRITICAL"
    verification_requirements: List[str] = Field(default_factory=list)
    rationale: str = ""

class UnifiedCampaignPlan(BaseModel):
    plan_id: str
    campaign_id: str
    repository_commit: str = "HEAD"
    summary: str
    finding_ids: List[str] = Field(default_factory=list)
    tasks: List[CampaignRemediationTask] = Field(default_factory=list)
    new_files: List[str] = Field(default_factory=list)
    modified_files: List[str] = Field(default_factory=list)
    dependency_changes: List[str] = Field(default_factory=list)
    configuration_changes: List[str] = Field(default_factory=list)
    test_changes: List[str] = Field(default_factory=list)
    conflicts_detected: List[str] = Field(default_factory=list)
    manual_actions_required: List[str] = Field(default_factory=list)
    overall_risk: str = "MEDIUM"
    requires_human_approval: bool = False
    created_at: str

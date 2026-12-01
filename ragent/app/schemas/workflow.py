from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from .analysis import FindingContext

class WorkflowStatus(str, Enum):
    CREATED = "CREATED"
    CONTEXT_ACQUISITION = "CONTEXT_ACQUISITION"
    ANALYZING = "ANALYZING"
    PLANNING = "PLANNING"
    VALIDATING_PLAN = "VALIDATING_PLAN"
    READY_FOR_EXECUTION = "READY_FOR_EXECUTION"
    EXECUTION_COORDINATION = "EXECUTION_COORDINATION"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"
    BLOCKED = "BLOCKED"

class StageName(str, Enum):
    REQUEST_INTAKE = "REQUEST_INTAKE"
    CONTEXT_ACQUISITION = "CONTEXT_ACQUISITION"
    VULNERABILITY_ANALYSIS = "VULNERABILITY_ANALYSIS"
    REMEDIATION_PLANNING = "REMEDIATION_PLANNING"
    PLAN_VALIDATION = "PLAN_VALIDATION"
    EXECUTION_COORDINATION = "EXECUTION_COORDINATION"
    RESULT_PREPARATION = "RESULT_PREPARATION"

class StageStatus(str, Enum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"
    BLOCKED = "BLOCKED"

class PlanValidationOutcome(str, Enum):
    VALID = "VALID"
    VALID_WITH_WARNINGS = "VALID_WITH_WARNINGS"
    INVALID = "INVALID"
    INSUFFICIENT_CONTEXT = "INSUFFICIENT_CONTEXT"

class OperationType(str, Enum):
    MODIFY_EXISTING_METHOD = "MODIFY_EXISTING_METHOD"
    MODIFY_EXISTING_CLASS = "MODIFY_EXISTING_CLASS"
    ADD_METHOD = "ADD_METHOD"
    ADD_CLASS = "ADD_CLASS"
    ADD_FILE = "ADD_FILE"
    REWRITE_FILE = "REWRITE_FILE"
    MODIFY_CONFIGURATION = "MODIFY_CONFIGURATION"
    MODIFY_DEPENDENCY = "MODIFY_DEPENDENCY"
    ADD_REGRESSION_TEST = "ADD_REGRESSION_TEST"
    INVESTIGATE_FURTHER = "INVESTIGATE_FURTHER"

class ExecutionStatus(str, Enum):
    NOT_READY = "NOT_READY"
    READY = "READY"
    BLOCKED = "BLOCKED"
    DISPATCHED = "DISPATCHED"

class ImplementationStep(BaseModel):
    step_id: str
    description: str
    target_file: str
    target_symbol: Optional[str] = None
    operation_type: OperationType
    rationale: str
    expected_change: str
    validation_requirements: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)
    risk_level: str = "MEDIUM"  # LOW, MEDIUM, HIGH

class RemediationPlan(BaseModel):
    plan_id: str
    workflow_id: str
    finding_id: str
    objective: str
    root_cause_summary: str
    proposed_strategy: str
    implementation_steps: List[ImplementationStep]
    target_files: List[str]
    affected_symbols: List[str] = Field(default_factory=list)
    required_context: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)
    regression_test_strategy: str = "Automated regression testing"
    security_considerations: List[str] = Field(default_factory=list)
    compatibility_considerations: List[str] = Field(default_factory=list)
    expected_behavior: str
    potential_side_effects: List[str] = Field(default_factory=list)
    risks: List[str] = Field(default_factory=list)
    assumptions: List[str] = Field(default_factory=list)
    unresolved_questions: List[str] = Field(default_factory=list)
    confidence: float = 0.95
    requires_human_review: bool = False

class PlanValidationResult(BaseModel):
    outcome: PlanValidationOutcome
    is_valid: bool
    validation_errors: List[str] = Field(default_factory=list)
    validation_warnings: List[str] = Field(default_factory=list)
    missing_context_items: List[str] = Field(default_factory=list)
    validated_at: str

class ExecutionRequest(BaseModel):
    execution_id: str
    workflow_id: str
    plan_id: str
    repository_root: str
    base_commit_sha: Optional[str] = None
    target_files: List[str]
    implementation_steps: List[ImplementationStep]
    execution_status: ExecutionStatus
    readiness_notes: str
    requires_human_approval: bool = False
    deferred_to_phase: str = "Phase 3 (Patch Generation Engine)"

class StageResult(BaseModel):
    stage_name: StageName
    status: StageStatus
    started_at: str
    completed_at: Optional[str] = None
    duration_ms: Optional[float] = None
    warnings: List[str] = Field(default_factory=list)
    errors: List[str] = Field(default_factory=list)
    retryable: bool = False
    output_summary: Optional[Dict[str, Any]] = None

class WorkflowRequest(BaseModel):
    workspace_path: str = Field(..., description="Absolute path to authorized repository workspace")
    finding: FindingContext
    workflow_id: Optional[str] = Field(default=None, description="Client-supplied correlation ID")
    repository_id: Optional[str] = None
    scan_id: Optional[str] = None
    commit_sha: Optional[str] = None
    context_budget: Optional[Dict[str, Any]] = None
    model_provider: Optional[str] = None
    execution_constraints: Optional[Dict[str, Any]] = None
    auto_remediate: bool = Field(default=False, description="Whether to execute end-to-end patch generation, multi-perspective review, and self-correction automatically")
    max_correction_rounds: int = Field(default=2, description="Maximum self-correction rounds if review requires changes")
    strict_review_policy: bool = Field(default=False, description="Enforce strict rejection policy during review")

class WorkflowResult(BaseModel):
    workflow_id: str
    final_status: WorkflowStatus
    finding_id: str
    repository_path: str
    commit_sha: Optional[str] = None
    vulnerability_analysis: Optional[Dict[str, Any]] = None
    remediation_plan: Optional[RemediationPlan] = None
    plan_validation: Optional[PlanValidationResult] = None
    execution_request: Optional[ExecutionRequest] = None
    patch_generation_result: Optional[Any] = None
    latest_review: Optional[Any] = None
    stage_results: List[StageResult] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    errors: List[str] = Field(default_factory=list)
    created_at: str
    completed_at: Optional[str] = None
    total_duration_ms: Optional[float] = None

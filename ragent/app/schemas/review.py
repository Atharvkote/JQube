from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class ReviewerType(str, Enum):
    SECURITY = "SECURITY"
    FUNCTIONAL = "FUNCTIONAL"
    COMPATIBILITY = "COMPATIBILITY"
    CODE_QUALITY = "CODE_QUALITY"
    TEST_QUALITY = "TEST_QUALITY"

class ReviewSeverity(str, Enum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    INFO = "INFO"

class ReviewerStatus(str, Enum):
    PASSED = "PASSED"
    PASSED_WITH_WARNINGS = "PASSED_WITH_WARNINGS"
    REJECTED = "REJECTED"
    INCONCLUSIVE = "INCONCLUSIVE"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"

class PatchReviewStatus(str, Enum):
    PENDING = "PENDING"
    REVIEWING = "REVIEWING"
    APPROVED_FOR_VERIFICATION = "APPROVED_FOR_VERIFICATION"
    APPROVED_WITH_WARNINGS = "APPROVED_WITH_WARNINGS"
    REQUIRES_CHANGES = "REQUIRES_CHANGES"
    REJECTED = "REJECTED"
    INCONCLUSIVE = "INCONCLUSIVE"
    FAILED = "FAILED"

class ReviewEvidenceItem(BaseModel):
    source: str = Field(..., description="E.g. GENERATED_FILE, ORIGINAL_FILE, STATIC_ANALYSIS, PLAN")
    file_path: str
    symbol: Optional[str] = None
    line_number: Optional[int] = None
    observation: str
    code_snippet: Optional[str] = None

class ReviewFinding(BaseModel):
    finding_id: str
    reviewer_type: ReviewerType
    category: str
    severity: ReviewSeverity
    confidence: float = Field(default=0.9, ge=0.0, le=1.0)
    title: str
    description: str
    affected_file: str
    affected_symbol: Optional[str] = None
    line_reference: Optional[int] = None
    evidence: List[ReviewEvidenceItem] = Field(default_factory=list)
    reasoning: str
    recommended_correction: str
    blocking: bool = False
    source_reference: Optional[str] = None

class ReviewerResult(BaseModel):
    reviewer_type: ReviewerType
    status: ReviewerStatus
    findings: List[ReviewFinding] = Field(default_factory=list)
    summary: str
    confidence: float = Field(default=0.9, ge=0.0, le=1.0)
    reviewed_files: List[str] = Field(default_factory=list)
    review_warnings: List[str] = Field(default_factory=list)
    review_errors: List[str] = Field(default_factory=list)
    duration_ms: float = 0.0
    reviewer_model: str = "deterministic-heuristic"
    review_started_at: str
    review_completed_at: str

class CorrectionInstruction(BaseModel):
    finding_id: str
    reviewer_type: ReviewerType
    severity: ReviewSeverity
    affected_file: str
    affected_symbol: Optional[str] = None
    defect_explanation: str
    expected_correction: str
    constraints: List[str] = Field(default_factory=list)
    related_step_id: Optional[str] = None

class PatchReviewResult(BaseModel):
    review_id: str
    workflow_id: str
    generation_id: str
    finding_id: str
    base_commit_sha: Optional[str] = None
    patch_hash: str
    review_status: PatchReviewStatus
    reviewer_results: List[ReviewerResult] = Field(default_factory=list)
    aggregated_findings: List[ReviewFinding] = Field(default_factory=list)
    blocking_findings: List[ReviewFinding] = Field(default_factory=list)
    non_blocking_findings: List[ReviewFinding] = Field(default_factory=list)
    required_corrections: List[CorrectionInstruction] = Field(default_factory=list)
    review_round: int = 1
    review_policy_version: str = "v1.0.0"
    created_at: str
    completed_at: Optional[str] = None

class ReviewPatchApiRequest(BaseModel):
    max_correction_rounds: int = Field(default=2, ge=0, le=5)
    model_provider: Optional[str] = None
    strict_policy: bool = False

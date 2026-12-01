from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from .generation import PatchGenerationResult
from .review import PatchReviewResult

class FeedbackCategory(str, Enum):
    BUILD_FAILURE = "BUILD_FAILURE"
    COMPILATION_FAILURE = "COMPILATION_FAILURE"
    REGRESSION_TEST_FAILURE = "REGRESSION_TEST_FAILURE"
    SECURITY_RESCAN_FINDING = "SECURITY_RESCAN_FINDING"
    DEPENDENCY_VULNERABILITY = "DEPENDENCY_VULNERABILITY"
    SECRET_DETECTION = "SECRET_DETECTION"
    PATCH_APPLICATION_FAILURE = "PATCH_APPLICATION_FAILURE"
    POLICY_REJECTION = "POLICY_REJECTION"
    VERIFICATION_INCOMPLETE = "VERIFICATION_INCOMPLETE"
    VERIFICATION_PASSED = "VERIFICATION_PASSED"

class VerificationStatus(str, Enum):
    PASSED = "PASSED"
    FAILED = "FAILED"
    INCOMPLETE = "INCOMPLETE"
    REJECTED = "REJECTED"
    ERROR = "ERROR"

class RemediationState(str, Enum):
    AWAITING_VERIFICATION = "AWAITING_VERIFICATION"
    FEEDBACK_RECEIVED = "FEEDBACK_RECEIVED"
    VALIDATING_FEEDBACK = "VALIDATING_FEEDBACK"
    ANALYZING_FAILURE = "ANALYZING_FAILURE"
    PLANNING_CORRECTION = "PLANNING_CORRECTION"
    GENERATING_CORRECTION = "GENERATING_CORRECTION"
    REVIEWING_CORRECTION = "REVIEWING_CORRECTION"
    READY_FOR_VERIFICATION = "READY_FOR_VERIFICATION"
    AWAITING_NEW_VERIFICATION = "AWAITING_NEW_VERIFICATION"
    VERIFICATION_PASSED_REPORTED = "VERIFICATION_PASSED_REPORTED"
    BLOCKED = "BLOCKED"
    RETRY_EXHAUSTED = "RETRY_EXHAUSTED"
    STALE_FEEDBACK = "STALE_FEEDBACK"
    CANCELLED = "CANCELLED"
    FAILED = "FAILED"

class FailureContext(BaseModel):
    failure_type: Optional[str] = None
    message: str = Field(..., max_length=10000)
    command: Optional[str] = None
    exit_code: Optional[int] = None
    test_name: Optional[str] = None
    test_class: Optional[str] = None
    stack_trace: Optional[str] = Field(default=None, max_length=50000)
    compiler_output: Optional[str] = Field(default=None, max_length=50000)
    scanner: Optional[str] = None
    rule_id: Optional[str] = None
    cwe_id: Optional[str] = None
    cve_id: Optional[str] = None
    affected_file: Optional[str] = None
    line_number: Optional[int] = None
    code_excerpt: Optional[str] = None
    expected_behavior: Optional[str] = None
    actual_behavior: Optional[str] = None

class EvidenceReference(BaseModel):
    evidence_id: str
    evidence_type: str
    produced_by: str
    verification_attempt_id: str
    artifact_hash: Optional[str] = None
    summary: Optional[str] = None

class VerificationFeedback(BaseModel):
    feedback_id: str
    idempotency_key: str
    workflow_id: str
    finding_id: str
    generation_id: str
    patch_hash: str
    base_commit_sha: Optional[str] = None
    verification_attempt_id: str
    verification_status: VerificationStatus
    feedback_category: FeedbackCategory
    severity: str = "HIGH"
    blocking: bool = True
    summary: str = Field(..., max_length=1000)
    created_at: str
    source: str = "JQube-Verification-Service"
    verification_policy_version: str = "v1.0.0"
    evidence_references: List[EvidenceReference] = Field(default_factory=list)
    failure_context: Optional[FailureContext] = None
    affected_files: List[str] = Field(default_factory=list)
    related_findings: List[str] = Field(default_factory=list)

class FailureClassification(BaseModel):
    primary_category: FeedbackCategory
    is_actionable: bool
    requires_code_change: bool
    failure_fingerprint: str
    root_cause_summary: str
    affected_file: Optional[str] = None
    affected_symbol: Optional[str] = None
    recommended_action: str

class RemediationAttemptRecord(BaseModel):
    attempt_number: int
    generation_id: str
    patch_hash: str
    verification_attempt_id: Optional[str] = None
    feedback_category: Optional[FeedbackCategory] = None
    failure_fingerprint: Optional[str] = None
    root_cause_hypothesis: Optional[str] = None
    correction_applied: Optional[str] = None
    persisted_failure: bool = False
    new_failure_introduced: bool = False
    resulting_patch_hash: Optional[str] = None
    review_status: Optional[str] = None
    created_at: str

class RemediationDecision(BaseModel):
    workflow_id: str
    feedback_id: str
    remediation_status: RemediationState
    action_taken: str
    attempt_number: int
    max_attempts: int
    candidate_patch_result: Optional[PatchGenerationResult] = None
    candidate_review_result: Optional[PatchReviewResult] = None
    notes: str
    blocking: bool = False

class RemediationStatusResponse(BaseModel):
    workflow_id: str
    remediation_status: RemediationState
    current_generation_id: Optional[str] = None
    current_patch_hash: Optional[str] = None
    attempts_used: int = 0
    max_attempts: int = 3
    is_terminal: bool = False
    latest_feedback_category: Optional[FeedbackCategory] = None
    readiness_notes: str = ""

class RemediationHistoryResponse(BaseModel):
    workflow_id: str
    remediation_status: RemediationState
    attempts_used: int
    max_attempts: int
    attempts: List[RemediationAttemptRecord] = Field(default_factory=list)
    feedback_received: List[VerificationFeedback] = Field(default_factory=list)
    latest_review: Optional[PatchReviewResult] = None

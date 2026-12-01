from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from .workflow import OperationType, ExecutionRequest

class GenerationStatus(str, Enum):
    PENDING = "PENDING"
    GENERATING = "GENERATING"
    COMPLETED = "COMPLETED"
    PARTIALLY_COMPLETED = "PARTIALLY_COMPLETED"
    FAILED = "FAILED"
    BLOCKED = "BLOCKED"

class ChangeStrategy(str, Enum):
    METHOD_MODIFICATION = "METHOD_MODIFICATION"
    CLASS_MODIFICATION = "CLASS_MODIFICATION"
    FULL_FILE_REWRITE = "FULL_FILE_REWRITE"
    NEW_FILE_CREATION = "NEW_FILE_CREATION"
    CONFIG_UPDATE = "CONFIG_UPDATE"
    TEST_CREATION = "TEST_CREATION"

class FileGenerationTask(BaseModel):
    task_id: str
    step_id: str
    file_path: str
    operation_type: OperationType
    change_strategy: ChangeStrategy
    target_symbol: Optional[str] = None
    original_content: Optional[str] = None
    original_content_hash: Optional[str] = None
    dependencies: List[str] = Field(default_factory=list)
    required_imports: List[str] = Field(default_factory=list)
    context: Dict[str, Any] = Field(default_factory=dict)
    expected_outcome: str
    constraints: List[str] = Field(default_factory=list)

class GeneratedFileChange(BaseModel):
    change_id: str
    implementation_step_id: str
    file_path: str
    operation_type: OperationType
    change_strategy: ChangeStrategy
    original_content_hash: Optional[str] = None
    generated_content: str = Field(..., description="Complete resulting file content for both new and modified files")
    generated_content_hash: str
    unified_diff: str
    target_symbol: Optional[str] = None
    rationale: str
    dependencies: List[str] = Field(default_factory=list)
    imports_added: List[str] = Field(default_factory=list)
    imports_removed: List[str] = Field(default_factory=list)
    preserved_behavior: str
    potential_side_effects: List[str] = Field(default_factory=list)
    generation_status: GenerationStatus

class PatchValidationReport(BaseModel):
    is_valid: bool
    structural_errors: List[str] = Field(default_factory=list)
    security_violations: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)

class PatchGenerationResult(BaseModel):
    generation_id: str
    workflow_id: str
    execution_id: str
    finding_id: str
    repository_id: Optional[str] = None
    base_commit_sha: Optional[str] = None
    generation_status: GenerationStatus
    generated_file_changes: List[GeneratedFileChange] = Field(default_factory=list)
    changed_files: List[str] = Field(default_factory=list)
    created_files: List[str] = Field(default_factory=list)
    rewritten_files: List[str] = Field(default_factory=list)
    modified_files: List[str] = Field(default_factory=list)
    total_files_changed: int = 0
    patch_hash: str
    generation_warnings: List[str] = Field(default_factory=list)
    generation_errors: List[str] = Field(default_factory=list)
    structural_validation: Optional[PatchValidationReport] = None
    created_at: str
    completed_at: Optional[str] = None

class PatchGenerationApiRequest(BaseModel):
    execution_request: Optional[ExecutionRequest] = None
    max_retries: int = Field(default=2, ge=0, le=5)
    model_provider: Optional[str] = None
    force_regenerate: bool = False

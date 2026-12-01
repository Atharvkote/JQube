from enum import Enum
from typing import Dict, List, Optional, Any, Set
from pydantic import BaseModel, Field

class TaskType(str, Enum):
    SECURITY_ANALYSIS = "SECURITY_ANALYSIS"
    REPOSITORY_ANALYSIS = "REPOSITORY_ANALYSIS"
    REMEDIATION_PLANNING = "REMEDIATION_PLANNING"
    CODE_GENERATION = "CODE_GENERATION"
    PATCH_CORRECTION = "PATCH_CORRECTION"
    SECURITY_REVIEW = "SECURITY_REVIEW"
    FUNCTIONAL_REVIEW = "FUNCTIONAL_REVIEW"
    COMPATIBILITY_REVIEW = "COMPATIBILITY_REVIEW"
    CODE_QUALITY_REVIEW = "CODE_QUALITY_REVIEW"
    TEST_QUALITY_REVIEW = "TEST_QUALITY_REVIEW"
    VERIFICATION_FEEDBACK_ANALYSIS = "VERIFICATION_FEEDBACK_ANALYSIS"

class ProviderType(str, Enum):
    OLLAMA = "ollama"
    GEMINI = "gemini"
    HEURISTIC = "heuristic"

class ModelCapability(str, Enum):
    STRUCTURED_JSON = "STRUCTURED_JSON"
    CODE_GENERATION = "CODE_GENERATION"
    TOOL_CALLING = "TOOL_CALLING"
    LARGE_CONTEXT = "LARGE_CONTEXT"
    REASONING = "REASONING"
    FAST_INFERENCE = "FAST_INFERENCE"

class TaskComplexity(str, Enum):
    SIMPLE = "SIMPLE"
    MODERATE = "MODERATE"
    COMPLEX = "COMPLEX"
    CRITICAL = "CRITICAL"

class RoutingContext(BaseModel):
    """
    Context for risk-adaptive and complexity-aware provider routing.
    """
    severity: Optional[str] = None  # CRITICAL, HIGH, MEDIUM, LOW
    vulnerability_category: Optional[str] = None
    affected_file_count: int = 1
    has_cross_file_dependencies: bool = False
    attempt_number: int = 1
    prior_failure_category: Optional[str] = None
    is_security_critical: bool = False

class ModelRouteConfig(BaseModel):
    task_type: TaskType
    preferred_provider: ProviderType
    preferred_model: str
    fallback_provider: Optional[ProviderType] = None
    fallback_model: Optional[str] = None
    required_capabilities: List[ModelCapability] = Field(default_factory=list)
    allow_heuristic_fallback: bool = True

class ModelInvocationProvenance(BaseModel):
    """
    Full cryptographic and execution provenance for every model invocation.
    Guarantees no silent substitutions or falsified model claims.
    """
    workflow_id: Optional[str] = None
    task_type: TaskType
    provider: str
    actual_model: str
    requested_model: str
    routing_reason: str
    is_fallback: bool = False
    fallback_reason: Optional[str] = None
    attempt_number: int = 1
    start_time: str
    completion_time: str
    latency_ms: float
    token_usage: Optional[Dict[str, int]] = None
    success: bool = True
    error_message: Optional[str] = None
    correlation_id: str

class ProviderHealthInfo(BaseModel):
    provider_type: ProviderType
    provider_name: str
    is_available: bool
    is_ready: bool
    base_url: Optional[str] = None
    configured_model: Optional[str] = None
    available_models: List[str] = Field(default_factory=list)
    latency_ms: Optional[float] = None
    last_error: Optional[str] = None
    error_timestamp: Optional[str] = None

class ProviderOverviewResponse(BaseModel):
    default_provider: str
    fallback_provider: str
    fallback_enabled: bool
    local_only: bool
    providers: Dict[str, ProviderHealthInfo]

class RoutingTableResponse(BaseModel):
    routes: Dict[str, ModelRouteConfig]
    local_only: bool
    fallback_enabled: bool

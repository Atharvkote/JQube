from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field

class EvaluationTask(BaseModel):
    task_id: str
    rule_id: str
    title: str
    severity: str
    target_file: str
    code_snippet: str
    expected_mitigation: str
    is_multi_file: bool = False

class StrategyEvaluationMetrics(BaseModel):
    strategy_name: str  # "ollama-only", "gemini-only", "hybrid"
    total_tasks: int
    successful_patches: int
    syntax_valid_count: int
    regression_tests_generated: int
    review_approvals: int
    original_vulnerabilities_resolved: int
    new_vulnerabilities_detected: int
    average_latency_ms: float
    total_correction_attempts: int
    provider_distribution: Dict[str, int] = Field(default_factory=dict)
    detailed_results: List[Dict[str, Any]] = Field(default_factory=list)

class EvaluationReport(BaseModel):
    timestamp: str
    machine_profile: str = "16GB RAM / Single Local Worker"
    strategies_evaluated: List[str]
    metrics_by_strategy: Dict[str, StrategyEvaluationMetrics]
    recommendation_summary: str

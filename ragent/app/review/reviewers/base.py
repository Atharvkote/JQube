import time
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import List, Optional
from ...schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus,
    ReviewEvidenceItem, ReviewFinding, ReviewerResult
)
from ..review_context import ReviewContext

class BaseReviewer(ABC):
    """
    Abstract base class for all independent patch reviewers.
    Enforces distinct reviewer role separation and evidence-grounded reporting.
    """

    def __init__(self, reviewer_type: ReviewerType, model_name: str = "deterministic-heuristic"):
        self.reviewer_type = reviewer_type
        self.model_name = model_name

    @abstractmethod
    async def review(self, ctx: ReviewContext) -> ReviewerResult:
        """Perform specialized independent evaluation on the patch candidate."""
        pass

    def create_evidence(
        self,
        source: str,
        file_path: str,
        observation: str,
        symbol: Optional[str] = None,
        line_number: Optional[int] = None,
        code_snippet: Optional[str] = None
    ) -> ReviewEvidenceItem:
        return ReviewEvidenceItem(
            source=source,
            file_path=file_path,
            symbol=symbol,
            line_number=line_number,
            observation=observation,
            code_snippet=code_snippet
        )

    def create_finding(
        self,
        category: str,
        severity: ReviewSeverity,
        title: str,
        description: str,
        affected_file: str,
        reasoning: str,
        recommended_correction: str,
        blocking: bool,
        evidence: List[ReviewEvidenceItem],
        affected_symbol: Optional[str] = None,
        line_reference: Optional[int] = None
    ) -> ReviewFinding:
        return ReviewFinding(
            finding_id=f"rf-{uuid.uuid4().hex[:10]}",
            reviewer_type=self.reviewer_type,
            category=category,
            severity=severity,
            confidence=0.95,
            title=title,
            description=description,
            affected_file=affected_file,
            affected_symbol=affected_symbol,
            line_reference=line_reference,
            evidence=evidence,
            reasoning=reasoning,
            recommended_correction=recommended_correction,
            blocking=blocking,
            source_reference=f"{affected_file}::{affected_symbol or 'file'}"
        )

    def build_result(
        self,
        status: ReviewerStatus,
        findings: List[ReviewFinding],
        summary: str,
        reviewed_files: List[str],
        start_time: float,
        warnings: Optional[List[str]] = None,
        errors: Optional[List[str]] = None
    ) -> ReviewerResult:
        duration_ms = round((time.time() - start_time) * 1000, 2)
        now_iso = datetime.now(timezone.utc).isoformat()
        return ReviewerResult(
            reviewer_type=self.reviewer_type,
            status=status,
            findings=findings,
            summary=summary,
            confidence=0.95,
            reviewed_files=reviewed_files,
            review_warnings=warnings or [],
            review_errors=errors or [],
            duration_ms=duration_ms,
            reviewer_model=self.model_name,
            review_started_at=datetime.fromtimestamp(start_time, tz=timezone.utc).isoformat(),
            review_completed_at=now_iso
        )

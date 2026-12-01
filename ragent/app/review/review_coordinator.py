import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from ..schemas.review import PatchReviewResult, ReviewerResult, ReviewerStatus
from .review_context import ReviewContext
from .review_policy import ReviewPolicy
from .review_aggregator import ReviewAggregator
from .reviewers.heuristic_reviewers import get_mandatory_heuristic_reviewers
from .reviewers.base import BaseReviewer

logger = logging.getLogger("ragent.review.coordinator")

class ReviewCoordinator:
    """
    Coordinates execution of all specialized reviewers across candidate patch artifacts.
    """

    @classmethod
    async def run_review(
        cls,
        ctx: ReviewContext,
        reviewers: Optional[List[BaseReviewer]] = None,
        policy: Optional[ReviewPolicy] = None
    ) -> PatchReviewResult:
        active_reviewers = reviewers or get_mandatory_heuristic_reviewers()
        active_policy = policy or ReviewPolicy()
        review_id = f"rev-{uuid.uuid4().hex[:12]}"
        now_iso = datetime.now(timezone.utc).isoformat()

        logger.info(
            f"[{ctx.workflow_id}] Starting round {ctx.review_round} review with {len(active_reviewers)} specialized reviewer(s)."
        )

        reviewer_results: List[ReviewerResult] = []
        for reviewer in active_reviewers:
            try:
                res = await reviewer.review(ctx)
                reviewer_results.append(res)
            except Exception as e:
                logger.exception(f"Reviewer {reviewer.reviewer_type.value} encountered unhandled exception: {e}")
                fail_res = reviewer.build_result(
                    status=ReviewerStatus.FAILED,
                    findings=[],
                    summary=f"Reviewer execution failed: {str(e)}",
                    reviewed_files=ctx.changed_files,
                    start_time=0.0,
                    errors=[str(e)]
                )
                reviewer_results.append(fail_res)

        status, all_findings, blocking, non_blocking, corrections = ReviewAggregator.aggregate(
            reviewer_results, active_policy
        )

        completed_iso = datetime.now(timezone.utc).isoformat()

        return PatchReviewResult(
            review_id=review_id,
            workflow_id=ctx.workflow_id,
            generation_id=ctx.generation_id,
            finding_id=ctx.finding.finding_id or "unknown",
            base_commit_sha=ctx.base_commit_sha,
            patch_hash=ctx.patch_hash,
            review_status=status,
            reviewer_results=reviewer_results,
            aggregated_findings=all_findings,
            blocking_findings=blocking,
            non_blocking_findings=non_blocking,
            required_corrections=corrections,
            review_round=ctx.review_round,
            review_policy_version=active_policy.version,
            created_at=now_iso,
            completed_at=completed_iso
        )

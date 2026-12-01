import logging
from typing import Dict, Any, Optional
from ..schemas.analysis import AnalysisRequest, AnalysisResponse, RepoContext
from ..agents.security_analyst import SecurityAnalystAgent
from .context import WorkflowContext

logger = logging.getLogger(__name__)

class AnalysisCoordinator:

    @classmethod
    async def coordinate_analysis(cls, ctx: WorkflowContext) -> AnalysisResponse:
        f = ctx.request.finding
        retrieved = ctx.retrieved_context or {}

        # Build RepoContext from snapshot and retrieved context
        repo_info = retrieved.get("repository", {})
        repo_ctx = RepoContext(
            repo_name=ctx.request.repository_id or repo_info.get("primary_language"),
            language=repo_info.get("primary_language"),
            commit_sha=ctx.request.commit_sha or retrieved.get("integrity", {}).get("commitSha"),
            branch=None
        )

        # Pass rich repository context
        analysis_req = AnalysisRequest(
            finding=f,
            repo=repo_ctx,
            model_provider=ctx.request.model_provider,
            repository_context=retrieved
        )

        logger.info(f"[{ctx.workflow_id}] Invoking SecurityAnalystAgent for finding {f.finding_id or f.rule_id}...")
        analysis_res = await SecurityAnalystAgent.analyze(analysis_req)

        # Enrich affected symbol if identified in Phase 1
        finding_ctx = retrieved.get("findingContext", {})
        containing_sym = finding_ctx.get("containingSymbol")
        if containing_sym and not getattr(analysis_res, "affected_symbol", None):
            analysis_res.affected_symbol = containing_sym

        return analysis_res

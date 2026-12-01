import uuid
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Any

from ..schemas.campaign_analysis import (
    CampaignAnalysisRequest, CampaignAnalysisResponse
)
from ..schemas.campaign_plan import UnifiedCampaignPlan
from ..schemas.generation import GeneratedFileChange
from ..context.engine import RepositoryContextEngine
from ..context.fingerprint import RepositoryFingerprintEngine
from ..context.models import RepositoryFingerprint
from .root_cause_engine import CampaignRootCauseEngine
from .campaign_planner import CampaignRemediationPlanner
from ..generation.campaign_generator import CampaignCodeGenerator, CampaignGenerationResult
from ..generation.conflict_detector import PatchConflictDetector

logger = logging.getLogger("ragent.workflow.campaign_orchestrator")

class CampaignContext:
    """
    Durable runtime state container for a repository remediation campaign.
    """
    def __init__(self, campaign_id: str, workspace_path: Path, commit_sha: Optional[str] = None):
        self.campaign_id = campaign_id
        self.workspace_path = workspace_path
        self.commit_sha = commit_sha or "HEAD"
        self.status = "CREATED"  # CREATED, ANALYZED, PLANNED, GENERATING, PATCH_READY, VERIFYING, VERIFIED, FAILED, REQUIRES_REVIEW
        self.fingerprint: Optional[RepositoryFingerprint] = None
        self.analysis: Optional[CampaignAnalysisResponse] = None
        self.plan: Optional[UnifiedCampaignPlan] = None
        self.generation_result: Optional[CampaignGenerationResult] = None
        self.verification_history: List[Dict[str, Any]] = []
        self.correction_count: int = 0
        self.created_at = datetime.now(timezone.utc).isoformat()
        self.updated_at = self.created_at

class CampaignStateManager:
    _registry: Dict[str, CampaignContext] = {}

    @classmethod
    def register(cls, ctx: CampaignContext):
        cls._registry[ctx.campaign_id] = ctx

    @classmethod
    def get(cls, campaign_id: str) -> Optional[CampaignContext]:
        return cls._registry.get(campaign_id)

    @classmethod
    def update_status(cls, campaign_id: str, status: str):
        ctx = cls.get(campaign_id)
        if ctx:
            ctx.status = status
            ctx.updated_at = datetime.now(timezone.utc).isoformat()

class CampaignOrchestrator:
    """
    Coordinates the full repository-centric campaign remediation lifecycle:
    1. Repository intelligence and fingerprinting
    2. Finding normalization and root-cause analysis
    3. Finding correlation and opportunity identification
    4. Unified, dependency-ordered remediation planning
    5. Coordinated multi-file patch generation and conflict reconciliation
    6. Scanner verification feedback ingestion and bounded self-correction
    """

    @classmethod
    async def analyze_campaign(
        cls,
        campaign_id: str,
        workspace_path: str,
        findings: List[Dict[str, Any]],
        commit_sha: Optional[str] = None
    ) -> CampaignAnalysisResponse:
        logger.info(f"[{campaign_id}] Starting campaign analysis for {len(findings)} findings...")
        ctx = CampaignContext(campaign_id, Path(workspace_path), commit_sha)
        CampaignStateManager.register(ctx)

        # 1. Fingerprint
        snapshot = RepositoryContextEngine.index_repository(workspace_path, commit_sha=commit_sha)
        ctx.fingerprint = snapshot.fingerprint

        # 2. Root cause analysis & finding correlation
        ctx.status = "ANALYZING"
        analysis = CampaignRootCauseEngine.analyze_campaign(
            campaign_id=campaign_id,
            workspace_path=workspace_path,
            raw_findings=findings,
            commit_sha=commit_sha
        )
        ctx.analysis = analysis
        ctx.status = "ANALYZED"
        return analysis

    @classmethod
    async def plan_campaign(
        cls,
        campaign_id: str,
        workspace_path: str,
        findings: List[Dict[str, Any]],
        commit_sha: Optional[str] = None
    ) -> UnifiedCampaignPlan:
        ctx = CampaignStateManager.get(campaign_id)
        if not ctx or not ctx.analysis:
            # Run analysis first if not already present
            analysis = await cls.analyze_campaign(campaign_id, workspace_path, findings, commit_sha)
            ctx = CampaignStateManager.get(campaign_id)
        else:
            analysis = ctx.analysis

        ctx.status = "PLANNING"
        plan = CampaignRemediationPlanner.create_campaign_plan(
            analysis=analysis,
            workspace_path=workspace_path,
            commit_sha=commit_sha
        )
        ctx.plan = plan
        ctx.status = "PLANNED"
        return plan

    @classmethod
    async def generate_campaign_patches(
        cls,
        campaign_id: str,
        workspace_path: str,
        findings: Optional[List[Dict[str, Any]]] = None,
        commit_sha: Optional[str] = None,
        model_provider: Optional[str] = None
    ) -> CampaignGenerationResult:
        ctx = CampaignStateManager.get(campaign_id)
        if not ctx or not ctx.plan:
            if not findings:
                raise ValueError(f"No findings or existing plan found for campaign '{campaign_id}'.")
            plan = await cls.plan_campaign(campaign_id, workspace_path, findings, commit_sha)
            ctx = CampaignStateManager.get(campaign_id)
        else:
            plan = ctx.plan

        ctx.status = "GENERATING"
        gen_result = await CampaignCodeGenerator.generate_campaign_patches(
            plan=plan,
            workspace_root=ctx.workspace_path,
            model_provider=model_provider
        )

        # Conflict Detection on Generated Changes
        conflict_report = PatchConflictDetector.detect_conflicts(
            gen_result.file_changes,
            ctx.workspace_path
        )
        if conflict_report.has_conflicts:
            logger.warning(
                f"[{campaign_id}] Detected {len(conflict_report.conflicts)} patch conflict(s) across files: {conflict_report.files_with_conflicts}"
            )
            for c in conflict_report.conflicts:
                gen_result.warnings.append(f"Conflict detected in {c.file_path}: {c.description}")

        ctx.generation_result = gen_result
        if gen_result.generation_status == "COMPLETED":
            ctx.status = "PATCH_READY"
        elif gen_result.generation_status == "PARTIAL":
            ctx.status = "REQUIRES_REVIEW"
        else:
            ctx.status = "FAILED"

        return gen_result

    @classmethod
    async def process_verification_feedback(
        cls,
        campaign_id: str,
        verification_report: Dict[str, Any],
        max_attempts: int = 3,
        model_provider: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Processes scanner execution feedback from an Evidence Gate run.
        If verification failed, performs bounded self-correction up to max_attempts.
        """
        ctx = CampaignStateManager.get(campaign_id)
        if not ctx:
            raise ValueError(f"Campaign '{campaign_id}' not found.")

        ctx.verification_history.append(verification_report)
        status_str = str(verification_report.get("status", "")).upper()

        if status_str == "PASSED":
            ctx.status = "VERIFIED"
            return {
                "campaign_id": campaign_id,
                "status": "VERIFIED",
                "message": "Independent verification passed. All checks verified.",
                "attempts_used": ctx.correction_count
            }

        # Check budget
        if ctx.correction_count >= max_attempts:
            ctx.status = "REQUIRES_REVIEW"
            return {
                "campaign_id": campaign_id,
                "status": "RETRY_EXHAUSTED",
                "message": f"Maximum self-correction budget ({max_attempts} attempts) reached. Escalating to human review.",
                "attempts_used": ctx.correction_count,
                "action_required": "HUMAN_REVIEW"
            }

        # Extract diagnostics
        failed_checks = verification_report.get("failed_checks", [])
        build_log = verification_report.get("build_log", "")
        test_log = verification_report.get("test_log", "")

        diagnostic_summary = f"Verification failed. Checks: {failed_checks}. Diagnostics: {build_log[:150]} {test_log[:150]}"
        logger.info(f"[{campaign_id}] Self-correction round {ctx.correction_count + 1} triggered: {diagnostic_summary}")

        ctx.correction_count += 1
        ctx.status = "CORRECTING"

        # Re-run patch generation with verification failure context
        if ctx.plan:
            # Annotate plan tasks with failure notes
            for t in ctx.plan.tasks:
                t.description += f" (CORRECTION ATTEMPT {ctx.correction_count}: address failures: {diagnostic_summary})"

            revised_gen = await CampaignCodeGenerator.generate_campaign_patches(
                plan=ctx.plan,
                workspace_root=ctx.workspace_path,
                model_provider=model_provider
            )
            ctx.generation_result = revised_gen
            ctx.status = "PATCH_READY"

            return {
                "campaign_id": campaign_id,
                "status": "PATCH_REVISED",
                "message": f"Generated revised patch set (attempt {ctx.correction_count}/{max_attempts}).",
                "patch_set_hash": revised_gen.patch_set_hash,
                "attempts_used": ctx.correction_count,
                "revised_files_count": len(revised_gen.file_changes)
            }

        return {
            "campaign_id": campaign_id,
            "status": "FAILED",
            "message": "Unable to self-correct without an active campaign plan."
        }

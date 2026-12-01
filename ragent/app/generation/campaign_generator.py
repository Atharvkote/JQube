import hashlib
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Tuple, Optional, Any
from pydantic import BaseModel, Field

from ..schemas.campaign_plan import UnifiedCampaignPlan, CampaignRemediationTask
from ..schemas.workflow import RemediationPlan, ImplementationStep, OperationType
from ..schemas.analysis import FindingContext
from ..schemas.generation import (
    FileGenerationTask, GeneratedFileChange, ChangeStrategy, GenerationStatus
)
from .code_generator import RepositoryAwareCodeGenerator
from .validator import GenerationValidator
from ..context.security import WorkspaceSecurity

logger = logging.getLogger("ragent.generation.campaign_generator")

class CampaignGenerationResult(BaseModel):
    campaign_id: str
    plan_id: str
    generation_status: str  # "COMPLETED", "PARTIAL", "FAILED"
    file_changes: List[GeneratedFileChange] = Field(default_factory=list)
    unified_patch: str = ""
    patch_set_hash: str = ""
    total_files_changed: int = 0
    new_files_count: int = 0
    modified_files_count: int = 0
    warnings: List[str] = Field(default_factory=list)
    errors: List[str] = Field(default_factory=list)
    generated_at: str = ""

class CampaignCodeGenerator:
    """
    Executes multi-file code generation across all tasks in a UnifiedCampaignPlan,
    maintains shared context across tasks, validates outputs, and aggregates
    an atomic multi-file patch set.
    """

    @classmethod
    async def generate_campaign_patches(
        cls,
        plan: UnifiedCampaignPlan,
        workspace_root: Path,
        model_provider: Optional[str] = None
    ) -> CampaignGenerationResult:
        logger.info(
            f"[{plan.campaign_id}] Starting coordinated generation for campaign plan '{plan.plan_id}' "
            f"({len(plan.tasks)} task(s))..."
        )
        workspace_root = Path(workspace_root).resolve()

        file_changes: List[GeneratedFileChange] = []
        prior_changes: Dict[str, GeneratedFileChange] = {}
        warnings: List[str] = []
        errors: List[str] = []
        new_files_count = 0
        modified_files_count = 0

        # Create dummy finding and plan adapters for task generator compatibility
        dummy_finding = FindingContext(
            finding_id=plan.finding_ids[0] if plan.finding_ids else "finding-0",
            rule_id="MultiFindingCampaign",
            title=plan.summary,
            severity=plan.overall_risk,
            file_path=plan.tasks[0].target_files[0] if plan.tasks and plan.tasks[0].target_files else "unknown"
        )
        dummy_plan = RemediationPlan(
            plan_id=plan.plan_id,
            workflow_id=plan.campaign_id,
            finding_id=dummy_finding.finding_id,
            objective=plan.summary,
            root_cause_summary=plan.summary,
            proposed_strategy="Repository Remediation Campaign",
            implementation_steps=[],
            target_files=[f for t in plan.tasks for f in t.target_files],
            expected_behavior="Secure repository code execution"
        )

        for task in plan.tasks:
            for target_file in task.target_files:
                norm_file = target_file.replace("\\", "/").strip("/")
                logger.info(f"Generating patch for task '{task.task_id}' on file '{norm_file}'...")

                # Read existing content if file exists
                orig_content = None
                orig_hash = None
                file_disk_path = workspace_root / norm_file

                if file_disk_path.exists() and file_disk_path.is_file():
                    try:
                        with open(file_disk_path, "r", encoding="utf-8", errors="replace") as f:
                            orig_content = f.read()
                        clean = orig_content.replace("\r\n", "\n")
                        orig_hash = hashlib.sha256(clean.encode("utf-8")).hexdigest()
                    except Exception as e:
                        logger.warning(f"Error reading existing file '{norm_file}': {e}")

                # Determine operation type and strategy
                op_type = OperationType.ADD_FILE if (task.operation_type == "ADD_FILE" or orig_content is None) else OperationType.MODIFY_EXISTING_CLASS
                strat = ChangeStrategy.FULL_FILE_REWRITE if op_type == OperationType.ADD_FILE else ChangeStrategy.METHOD_MODIFICATION

                if "test" in norm_file.lower():
                    strat = ChangeStrategy.TEST_CREATION
                elif any(norm_file.endswith(ext) for ext in (".properties", ".yml", ".yaml", ".env", ".example")):
                    strat = ChangeStrategy.CONFIG_UPDATE

                f_task = FileGenerationTask(
                    task_id=f"{task.task_id}-{Path(norm_file).stem}",
                    step_id=task.task_id,
                    file_path=norm_file,
                    operation_type=op_type,
                    change_strategy=strat,
                    target_symbol=task.target_symbol,
                    original_content_hash=orig_hash,
                    original_content=orig_content,
                    expected_outcome=task.description,
                    constraints=[
                        "Do not include placeholder comments",
                        "Must compile cleanly with language conventions",
                        "Do not alter unrelated code"
                    ],
                    context={"rationale": task.rationale, "task_title": task.title}
                )

                try:
                    change = await RepositoryAwareCodeGenerator.generate_file_change(
                        task=f_task,
                        plan=dummy_plan,
                        finding=dummy_finding,
                        workspace_root=workspace_root,
                        prior_changes=prior_changes,
                        model_provider=model_provider
                    )

                    # Validate generated output
                    val_report = GenerationValidator.validate_file_change(
                        task=f_task,
                        generated_content=change.generated_content,
                        unified_diff=change.unified_diff,
                        workspace_root=workspace_root
                    )

                    if not val_report.is_valid:
                        msg = f"Task '{task.task_id}' for '{norm_file}' validation failed: {'; '.join(val_report.structural_errors + val_report.security_violations)}"
                        logger.warning(msg)
                        warnings.append(msg)
                    else:
                        logger.info(f"Generated and validated change for '{norm_file}'.")

                    file_changes.append(change)
                    prior_changes[norm_file] = change

                    if op_type == OperationType.ADD_FILE:
                        new_files_count += 1
                    else:
                        modified_files_count += 1

                except Exception as ex:
                    err_msg = f"Failed to generate patch for '{norm_file}': {str(ex)}"
                    logger.error(err_msg)
                    errors.append(err_msg)

        # Assemble unified patch set
        diff_chunks = []
        for fc in file_changes:
            if fc.unified_diff and fc.unified_diff.strip():
                diff_chunks.append(fc.unified_diff.strip())

        unified_patch = "\n\n".join(diff_chunks) + "\n" if diff_chunks else ""
        patch_hash = hashlib.sha256(unified_patch.encode("utf-8")).hexdigest() if unified_patch else ""

        status = "COMPLETED"
        if errors and not file_changes:
            status = "FAILED"
        elif errors or warnings:
            status = "PARTIAL"

        return CampaignGenerationResult(
            campaign_id=plan.campaign_id,
            plan_id=plan.plan_id,
            generation_status=status,
            file_changes=file_changes,
            unified_patch=unified_patch,
            patch_set_hash=patch_hash,
            total_files_changed=len(file_changes),
            new_files_count=new_files_count,
            modified_files_count=modified_files_count,
            warnings=warnings,
            errors=errors,
            generated_at=datetime.now(timezone.utc).isoformat()
        )

import logging
from pathlib import Path
from typing import List, Dict, Tuple, Optional
from ..schemas.workflow import RemediationPlan
from ..schemas.analysis import FindingContext
from ..schemas.generation import (
    FileGenerationTask, GeneratedFileChange, GenerationStatus
)
from .code_generator import RepositoryAwareCodeGenerator
from .validator import GenerationValidator

logger = logging.getLogger("ragent.generation.coordinator")

class FileGenerationCoordinator:
    """
    Coordinates file-level code generation tasks across dependent files,
    maintains shared context across steps, and executes bounded correction loops.
    """

    @classmethod
    async def coordinate_generation(
        cls,
        tasks: List[FileGenerationTask],
        plan: RemediationPlan,
        finding: FindingContext,
        workspace_root: Path,
        max_retries: int = 2,
        model_provider: Optional[str] = None
    ) -> Tuple[List[GeneratedFileChange], List[str], List[str]]:
        generated_changes: List[GeneratedFileChange] = []
        prior_changes: Dict[str, GeneratedFileChange] = {}
        all_warnings: List[str] = []
        all_errors: List[str] = []

        logger.info(f"Starting coordinated generation across {len(tasks)} file task(s).")

        for task in tasks:
            task_success = False
            retry_count = 0
            retry_feedback: Optional[str] = None
            last_change: Optional[GeneratedFileChange] = None

            while retry_count <= max_retries:
                attempt_str = f"attempt {retry_count + 1}/{max_retries + 1}"
                logger.info(f"Generating change for '{task.file_path}' ({task.operation_type.value}, {attempt_str})")

                change = await RepositoryAwareCodeGenerator.generate_file_change(
                    task=task,
                    plan=plan,
                    finding=finding,
                    workspace_root=workspace_root,
                    prior_changes=prior_changes,
                    model_provider=model_provider,
                    retry_feedback=retry_feedback
                )
                last_change = change

                # Validate generated output
                report = GenerationValidator.validate_file_change(
                    task=task,
                    generated_content=change.generated_content,
                    unified_diff=change.unified_diff,
                    workspace_root=workspace_root
                )

                if report.is_valid:
                    logger.info(f"Successfully validated generated change for '{task.file_path}'.")
                    if report.warnings:
                        all_warnings.extend(report.warnings)
                    generated_changes.append(change)
                    prior_changes[task.file_path] = change
                    task_success = True
                    break
                else:
                    failures = report.structural_errors + report.security_violations
                    logger.warning(
                        f"Validation failure for '{task.file_path}' ({attempt_str}): {'; '.join(failures)}"
                    )

                    if retry_count < max_retries:
                        retry_count += 1
                        retry_feedback = (
                            f"Previous generated output for {task.file_path} failed validation with errors: "
                            f"{'; '.join(failures)}. Please correct these issues and produce complete valid code."
                        )
                    else:
                        # Retry budget exhausted
                        error_msg = (
                            f"Generation validation failed for '{task.file_path}' after {max_retries + 1} attempts. "
                            f"Errors: {'; '.join(failures)}"
                        )
                        all_errors.append(error_msg)
                        change.generation_status = GenerationStatus.FAILED
                        generated_changes.append(change)
                        break

            if not task_success:
                logger.error(f"Task '{task.task_id}' for file '{task.file_path}' failed to produce valid output.")
                # Halt further generation of downstream dependent files
                all_errors.append(f"Aborting subsequent dependent tasks due to failure in step '{task.step_id}'.")
                break

        return generated_changes, all_warnings, all_errors

import hashlib
import logging
import uuid
from pathlib import Path
from typing import List, Dict, Optional, Set, Any
from ..schemas.workflow import RemediationPlan, ImplementationStep, OperationType
from ..schemas.generation import (
    FileGenerationTask, ChangeStrategy
)
from ..context.security import WorkspaceSecurity, SecurityError
from ..context.snapshot import RepositorySnapshot

logger = logging.getLogger("ragent.generation.planner")

class PlanningConflictError(Exception):
    """Raised when conflicting file operations cannot be safely coordinated."""
    pass

class FileChangePlanner:
    """
    Transforms a validated RemediationPlan into concrete, dependency-ordered
    FileGenerationTask specifications.
    """

    @classmethod
    def plan_tasks(
        cls,
        plan: RemediationPlan,
        workspace_root: Path,
        snapshot: Optional[RepositorySnapshot] = None
    ) -> List[FileGenerationTask]:
        workspace_root = Path(workspace_root).resolve()
        tasks_by_step: Dict[str, FileGenerationTask] = {}
        files_targeted: Dict[str, List[str]] = {}

        for step in plan.implementation_steps:
            task = cls._create_task_for_step(step, plan, workspace_root)
            tasks_by_step[step.step_id] = task

            rel_norm = task.file_path
            if rel_norm not in files_targeted:
                files_targeted[rel_norm] = []
            files_targeted[rel_norm].append(step.step_id)

        # Conflict Detection: multiple operations on same file
        for file_path, step_ids in files_targeted.items():
            if len(step_ids) > 1:
                # Check whether there is a declared dependency chain between them
                has_ordering = False
                for sid in step_ids:
                    s_task = tasks_by_step[sid]
                    if any(dep in step_ids for dep in s_task.dependencies):
                        has_ordering = True
                        break
                if not has_ordering:
                    # Auto-chain them so they don't overwrite each other unpredictably
                    for idx in range(1, len(step_ids)):
                        prev_sid = step_ids[idx - 1]
                        curr_sid = step_ids[idx]
                        if prev_sid not in tasks_by_step[curr_sid].dependencies:
                            tasks_by_step[curr_sid].dependencies.append(prev_sid)
                    logger.warning(
                        f"Auto-chained multi-step modifications targeting identical file '{file_path}': {step_ids}"
                    )

        # Topological sorting based on dependencies
        sorted_tasks = cls._topological_sort(tasks_by_step)
        return sorted_tasks

    @classmethod
    def _create_task_for_step(
        cls,
        step: ImplementationStep,
        plan: RemediationPlan,
        workspace_root: Path
    ) -> FileGenerationTask:
        rel_path = step.target_file.replace("\\", "/").strip("/")

        # Validate path safety
        try:
            target_disk_path = WorkspaceSecurity.validate_relative_path(workspace_root, rel_path)
        except SecurityError as se:
            raise se

        # Read existing content if present
        original_content = None
        original_content_hash = None

        if target_disk_path.exists() and target_disk_path.is_file():
            try:
                with open(target_disk_path, "r", encoding="utf-8", errors="replace") as f:
                    original_content = f.read()
                clean = original_content.replace("\r\n", "\n")
                original_content_hash = hashlib.sha256(clean.encode("utf-8")).hexdigest()
            except Exception as e:
                logger.warning(f"Could not read existing content for {rel_path}: {e}")

        # Resolve ChangeStrategy
        strategy = cls._resolve_strategy(step.operation_type, original_content is not None, step)

        # Assemble constraints
        constraints = [
            "Preserve unrelated methods and public API contracts.",
            "Maintain existing package declarations, imports, and framework annotations.",
            "Do not introduce hardcoded secrets or disable authentication/authorization.",
            "Generate complete resulting file content, not partial snippets or TODO stubs."
        ]
        if step.validation_requirements:
            constraints.extend(step.validation_requirements)

        task_id = f"task-{uuid.uuid4().hex[:10]}"

        return FileGenerationTask(
            task_id=task_id,
            step_id=step.step_id,
            file_path=rel_path,
            operation_type=step.operation_type,
            change_strategy=strategy,
            target_symbol=step.target_symbol,
            original_content=original_content,
            original_content_hash=original_content_hash,
            dependencies=list(step.dependencies),
            required_imports=[],
            context={
                "rationale": step.rationale,
                "expected_change": step.expected_change,
                "risk_level": step.risk_level,
                "plan_objective": plan.objective
            },
            expected_outcome=step.expected_change,
            constraints=constraints
        )

    @classmethod
    def _resolve_strategy(
        cls,
        op_type: OperationType,
        file_exists: bool,
        step: ImplementationStep
    ) -> ChangeStrategy:
        if op_type == OperationType.REWRITE_FILE:
            return ChangeStrategy.FULL_FILE_REWRITE
        elif op_type in (OperationType.ADD_FILE, OperationType.ADD_CLASS) and not file_exists:
            return ChangeStrategy.NEW_FILE_CREATION
        elif op_type == OperationType.ADD_REGRESSION_TEST:
            return ChangeStrategy.TEST_CREATION
        elif op_type in (OperationType.MODIFY_CONFIGURATION, OperationType.MODIFY_DEPENDENCY):
            return ChangeStrategy.CONFIG_UPDATE
        elif op_type == OperationType.MODIFY_EXISTING_CLASS:
            return ChangeStrategy.CLASS_MODIFICATION
        elif op_type in (OperationType.MODIFY_EXISTING_METHOD, OperationType.ADD_METHOD):
            if not file_exists:
                return ChangeStrategy.NEW_FILE_CREATION
            return ChangeStrategy.METHOD_MODIFICATION
        elif op_type == OperationType.ADD_CLASS and file_exists:
            return ChangeStrategy.CLASS_MODIFICATION
        else:
            return ChangeStrategy.FULL_FILE_REWRITE if file_exists else ChangeStrategy.NEW_FILE_CREATION

    @classmethod
    def _topological_sort(
        cls,
        tasks_by_step: Dict[str, FileGenerationTask]
    ) -> List[FileGenerationTask]:
        visited: Set[str] = set()
        temp_visited: Set[str] = set()
        ordered_tasks: List[FileGenerationTask] = []

        def visit(step_id: str):
            if step_id in temp_visited:
                # Cycle detected - log warning and break circular link
                logger.warning(f"Circular dependency detected in plan steps at '{step_id}'. Breaking cycle.")
                return
            if step_id not in visited:
                temp_visited.add(step_id)
                task = tasks_by_step.get(step_id)
                if task:
                    for dep in task.dependencies:
                        if dep in tasks_by_step:
                            visit(dep)
                temp_visited.remove(step_id)
                visited.add(step_id)
                if task:
                    ordered_tasks.append(task)

        for step_id in sorted(tasks_by_step.keys()):
            if step_id not in visited:
                visit(step_id)

        return ordered_tasks

from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Set, Optional
from ..schemas.workflow import (
    RemediationPlan, ImplementationStep, PlanValidationResult, PlanValidationOutcome,
    OperationType
)
from ..context.security import WorkspaceSecurity, SecurityError
from .context import WorkflowContext

FORBIDDEN_PATH_SUBSTRINGS = [
    ".git/", ".git\\", "etc/", "etc\\", "windows/", "windows\\", "system32", "dev/"
]

class PlanValidator:

    @classmethod
    def validate_plan(
        cls,
        ctx: WorkflowContext,
        plan: RemediationPlan
    ) -> PlanValidationResult:
        errors: List[str] = []
        warnings: List[str] = []
        missing_context: List[str] = []

        workspace_root = ctx.workspace_root
        retrieved = ctx.retrieved_context or {}
        snapshot = ctx.repository_snapshot

        # Check 1: Finding ID alignment
        expected_fid = ctx.request.finding.finding_id or ctx.request.finding.rule_id
        if plan.finding_id != expected_fid and expected_fid:
            errors.append(f"Plan finding_id '{plan.finding_id}' does not match request finding_id '{expected_fid}'.")

        # Check 2: Context Sufficiency
        retrieved_items = retrieved.get("retrievedItems", [])
        if not retrieved_items:
            missing_context.append("No repository source context was retrieved for this vulnerability.")
            return PlanValidationResult(
                outcome=PlanValidationOutcome.INSUFFICIENT_CONTEXT,
                is_valid=False,
                validation_errors=["Cannot validate remediation plan: zero source context retrieved."],
                validation_warnings=warnings,
                missing_context_items=missing_context,
                validated_at=datetime.now(timezone.utc).isoformat()
            )

        # Check 3: Target File Paths & Workspace Containment
        for tf in plan.target_files:
            clean_tf = tf.replace("\\", "/").strip("/")

            # Check forbidden system/git paths
            for forbidden in FORBIDDEN_PATH_SUBSTRINGS:
                if forbidden in clean_tf.lower():
                    errors.append(f"Target file '{tf}' references forbidden internal path '{forbidden}'.")

            try:
                resolved_path = WorkspaceSecurity.validate_relative_path(workspace_root, clean_tf)
            except SecurityError as se:
                errors.append(f"Security boundary violation for target file '{tf}': {str(se)}")
                continue

            # If not an ADD_FILE operation, the file must exist
            is_new_file = any(
                step.target_file == tf and step.operation_type == OperationType.ADD_FILE
                for step in plan.implementation_steps
            )
            if not is_new_file and not resolved_path.is_file():
                errors.append(f"Target file '{tf}' does not exist in repository workspace.")

        # Check 4: Symbol Existence in Target Files
        if snapshot and snapshot.symbol_index:
            for step in plan.implementation_steps:
                if step.target_symbol and step.operation_type in {
                    OperationType.MODIFY_EXISTING_METHOD,
                    OperationType.MODIFY_EXISTING_CLASS
                }:
                    clean_tf = step.target_file.replace("\\", "/").strip("/")
                    symbols_in_file = snapshot.symbol_index.find_by_file(clean_tf)
                    symbol_names = {s.name for s in symbols_in_file}
                    if symbols_in_file and step.target_symbol not in symbol_names:
                        # Check fuzzy match or warn
                        warnings.append(
                            f"Target symbol '{step.target_symbol}' was not explicitly matched in '{clean_tf}'. "
                            f"Known symbols: {list(symbol_names)[:5]}"
                        )

        # Check 5: Operations Validity & Dangerous Commands
        for step in plan.implementation_steps:
            if not isinstance(step.operation_type, OperationType):
                errors.append(f"Implementation step '{step.step_id}' has unsupported operation type '{step.operation_type}'.")

            # Verify no unauthorized command execution instructions in descriptions
            desc_lower = step.description.lower() + " " + step.expected_change.lower()
            if any(cmd in desc_lower for cmd in ["rm -rf", "curl | sh", "chmod 777", "eval(", "exec("]):
                errors.append(f"Implementation step '{step.step_id}' contains unsafe shell/script execution instruction.")

        # Check 6: Verification Boundary Invariant
        # The plan must NEVER claim authoritative self-certification
        plan_text = (plan.objective + " " + plan.proposed_strategy + " " + plan.regression_test_strategy).lower()
        if "self-certif" in plan_text or "authorize acceptance" in plan_text or "bypass jqube" in plan_text:
            errors.append("Plan violates verification boundary: R-Agent cannot self-certify remediation acceptance.")

        # Check 7: Regression Test Coverage
        has_test_step = any(
            step.operation_type == OperationType.ADD_REGRESSION_TEST or "test" in step.target_file.lower()
            for step in plan.implementation_steps
        )
        if not has_test_step:
            warnings.append("Plan does not include an explicit regression test implementation step.")

        # Check 8: Implementation Steps Dependency Graph & Cycle Detection
        step_ids = {s.step_id for s in plan.implementation_steps}
        for step in plan.implementation_steps:
            for dep in step.dependencies:
                if dep == step.step_id:
                    errors.append(f"Implementation step '{step.step_id}' depends on itself.")
                elif dep not in step_ids:
                    errors.append(f"Implementation step '{step.step_id}' depends on unknown step '{dep}'.")

        cycle = cls._detect_cycles(plan.implementation_steps)
        if cycle:
            errors.append(f"Cyclic dependency detected in remediation plan implementation steps: {' -> '.join(cycle)}")

        # Determine outcome
        now_iso = datetime.now(timezone.utc).isoformat()
        if errors:
            outcome = PlanValidationOutcome.INVALID
            is_valid = False
        elif warnings:
            outcome = PlanValidationOutcome.VALID_WITH_WARNINGS
            is_valid = True
        else:
            outcome = PlanValidationOutcome.VALID
            is_valid = True

        return PlanValidationResult(
            outcome=outcome,
            is_valid=is_valid,
            validation_errors=errors,
            validation_warnings=warnings,
            missing_context_items=missing_context,
            validated_at=now_iso
        )

    @classmethod
    def _detect_cycles(cls, steps: List[ImplementationStep]) -> Optional[List[str]]:
        adj: Dict[str, List[str]] = {s.step_id: list(s.dependencies) for s in steps}
        visited: Dict[str, int] = {}  # 0: unvisited, 1: visiting, 2: visited
        path: List[str] = []

        def dfs(node: str) -> Optional[List[str]]:
            visited[node] = 1
            path.append(node)
            for neighbor in adj.get(node, []):
                if neighbor not in adj:
                    continue
                if visited.get(neighbor) == 1:
                    cycle_start = path.index(neighbor)
                    return path[cycle_start:] + [neighbor]
                if visited.get(neighbor) != 2:
                    res = dfs(neighbor)
                    if res:
                        return res
            visited[node] = 2
            path.pop()
            return None

        for s in steps:
            if visited.get(s.step_id) != 2:
                cycle = dfs(s.step_id)
                if cycle:
                    return cycle
        return None

import uuid
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Set, Optional, Any, Tuple
from ..schemas.campaign_analysis import CampaignAnalysisResponse, CorrelatedFindingGroup, NormalizedFinding
from ..schemas.campaign_plan import UnifiedCampaignPlan, CampaignRemediationTask
from ..context.engine import RepositoryContextEngine
from ..context.models import FileCategory

logger = logging.getLogger("ragent.workflow.campaign_planner")

class CampaignRemediationPlanner:
    """
    Synthesizes a unified, dependency-ordered, risk-classified remediation plan
    for an entire campaign containing multiple security findings.
    """

    @classmethod
    def create_campaign_plan(
        cls,
        analysis: CampaignAnalysisResponse,
        workspace_path: str,
        commit_sha: Optional[str] = None
    ) -> UnifiedCampaignPlan:
        plan_id = f"plan-{uuid.uuid4().hex[:10]}"
        campaign_id = analysis.campaign_id
        logger.info(f"[{campaign_id}] Creating unified remediation plan for {analysis.total_findings} findings...")

        snapshot = RepositoryContextEngine.index_repository(workspace_path, commit_sha=commit_sha)
        workspace_root = snapshot.workspace_path

        tasks: List[CampaignRemediationTask] = []
        new_files: List[str] = []
        modified_files: List[str] = []
        dependency_changes: List[str] = []
        configuration_changes: List[str] = []
        test_changes: List[str] = []
        conflicts_detected: List[str] = []
        manual_actions: List[str] = []

        files_targeted_by_tasks: Dict[str, List[str]] = {}

        # 1. Process each correlated finding group
        for group in analysis.correlated_groups:
            cls._plan_tasks_for_group(
                group=group,
                analysis=analysis,
                workspace_root=workspace_root,
                tasks=tasks,
                new_files=new_files,
                modified_files=modified_files,
                dependency_changes=dependency_changes,
                configuration_changes=configuration_changes,
                test_changes=test_changes,
                manual_actions=manual_actions
            )

        # 2. Check for conflicting modifications (multiple tasks modifying the same file)
        for task in tasks:
            for tf in task.target_files:
                norm_tf = tf.replace("\\", "/").strip("/")
                files_targeted_by_tasks.setdefault(norm_tf, []).append(task.task_id)

        task_by_id = {t.task_id: t for t in tasks}

        for fpath, tids in files_targeted_by_tasks.items():
            if len(tids) > 1:
                conflicts_detected.append(
                    f"Multiple remediation tasks target identical file '{fpath}': {', '.join(tids)}. Auto-coordinating sequence."
                )
                # Ensure sequential dependency chaining so modifications don't race
                for i in range(1, len(tids)):
                    prev_id = tids[i - 1]
                    curr_id = tids[i]
                    if prev_id not in task_by_id[curr_id].dependencies:
                        task_by_id[curr_id].dependencies.append(prev_id)

        # 3. Dependency-Aware Topological Sorting
        ordered_tasks = cls._topological_sort(tasks)

        # 4. Overall Risk Assessment
        overall_risk, requires_human_approval = cls._assess_campaign_risk(ordered_tasks, analysis)

        summary = (
            f"Unified campaign plan ({len(ordered_tasks)} tasks) addressing {analysis.total_findings} finding(s) "
            f"across {len(modified_files)} modified file(s) and {len(new_files)} new file(s). Risk: {overall_risk}."
        )

        return UnifiedCampaignPlan(
            plan_id=plan_id,
            campaign_id=campaign_id,
            repository_commit=commit_sha or "HEAD",
            summary=summary,
            finding_ids=[f.finding_id for f in analysis.normalized_findings],
            tasks=ordered_tasks,
            new_files=sorted(list(set(new_files))),
            modified_files=sorted(list(set(modified_files))),
            dependency_changes=sorted(list(set(dependency_changes))),
            configuration_changes=sorted(list(set(configuration_changes))),
            test_changes=sorted(list(set(test_changes))),
            conflicts_detected=conflicts_detected,
            manual_actions_required=manual_actions,
            overall_risk=overall_risk,
            requires_human_approval=requires_human_approval,
            created_at=datetime.now(timezone.utc).isoformat()
        )

    @classmethod
    def _plan_tasks_for_group(
        cls,
        group: CorrelatedFindingGroup,
        analysis: CampaignAnalysisResponse,
        workspace_root: Path,
        tasks: List[CampaignRemediationTask],
        new_files: List[str],
        modified_files: List[str],
        dependency_changes: List[str],
        configuration_changes: List[str],
        test_changes: List[str],
        manual_actions: List[str]
    ):
        findings_in_group = [
            f for f in analysis.normalized_findings if f.finding_id in group.finding_ids
        ]
        if not findings_in_group:
            return

        cat = findings_in_group[0].vulnerability_category
        target_file = findings_in_group[0].file_path

        # Case 1: SQL Injection
        if cat == "SQL_INJECTION":
            # Task 1: Refactor Repository / Query abstraction
            t1_id = f"task-sqli-{uuid.uuid4().hex[:6]}"
            tasks.append(CampaignRemediationTask(
                task_id=t1_id,
                title=f"Parameterize SQL queries in {target_file}",
                description=f"Refactor dynamic SQL queries to use prepared statements and parameter binding for findings: {', '.join(group.finding_ids)}",
                operation_type="MODIFY_FILE",
                target_files=[target_file],
                related_finding_ids=group.finding_ids,
                dependencies=[],
                risk="MEDIUM",
                verification_requirements=[
                    "Queries compile cleanly",
                    "No dynamic SQL string concatenation remains"
                ],
                rationale=group.root_cause_summary
            ))
            modified_files.append(target_file)

            # Task 2: Add Automated Regression Test
            test_file = cls._suggest_test_file(target_file, workspace_root)
            t2_id = f"task-test-{uuid.uuid4().hex[:6]}"
            is_new_test = not (workspace_root / test_file).exists()
            tasks.append(CampaignRemediationTask(
                task_id=t2_id,
                title=f"Add SQL injection regression test in {test_file}",
                description=f"Create test case asserting query parameterization and safe handling of SQL injection payloads",
                operation_type="ADD_FILE" if is_new_test else "MODIFY_FILE",
                target_files=[test_file],
                related_finding_ids=group.finding_ids,
                dependencies=[t1_id],
                risk="LOW",
                verification_requirements=[
                    "Test compiles and passes",
                    "Asserts parameter binding"
                ],
                rationale="Prevent future regressions of SQL injection vulnerability"
            ))
            if is_new_test: new_files.append(test_file)
            else: modified_files.append(test_file)
            test_changes.append(test_file)

        # Case 2: Hardcoded Secrets
        elif cat == "HARDCODED_SECRET":
            # Task 1: Add .env.example or update configuration template
            cfg_file = ".env.example"
            t_cfg_id = f"task-cfg-{uuid.uuid4().hex[:6]}"
            is_new_cfg = not (workspace_root / cfg_file).exists()
            tasks.append(CampaignRemediationTask(
                task_id=t_cfg_id,
                title=f"Declare dynamic environment variable template in {cfg_file}",
                description="Declare placeholder environment variables for credentials extracted from source files",
                operation_type="ADD_FILE" if is_new_cfg else "MODIFY_FILE",
                target_files=[cfg_file],
                related_finding_ids=group.finding_ids,
                dependencies=[],
                risk="LOW",
                verification_requirements=["No secret literal values present in file"],
                rationale="Provide standard template for deployment secret injection"
            ))
            if is_new_cfg: new_files.append(cfg_file)
            else: modified_files.append(cfg_file)
            configuration_changes.append(cfg_file)

            # Task 2..N: Remove secret literals from source files
            prev_dep = t_cfg_id
            for f in findings_in_group:
                t_src_id = f"task-sec-{uuid.uuid4().hex[:6]}"
                tasks.append(CampaignRemediationTask(
                    task_id=t_src_id,
                    title=f"Remove hardcoded secret literal from {f.file_path}",
                    description=f"Replace literal credential with environment variable lookup for finding {f.finding_id}",
                    operation_type="MODIFY_FILE",
                    target_files=[f.file_path],
                    related_finding_ids=[f.finding_id],
                    dependencies=[prev_dep],
                    risk="MEDIUM",
                    verification_requirements=["Secret literal removed", "Code compiles cleanly"],
                    rationale="Eliminate credential exposure in source code"
                ))
                modified_files.append(f.file_path)

            manual_actions.append(
                "Rotate any exposed credentials in external providers and update runtime environment secrets."
            )

        # Case 3: Rate Limiting & DoS
        elif cat == "RATE_LIMITING_DOS":
            # Task 1: Add Rate Limiting Filter / Component
            rl_file = cls._suggest_rate_limiter_file(target_file, workspace_root)
            t_rl_id = f"task-rl-comp-{uuid.uuid4().hex[:6]}"
            is_new_rl = not (workspace_root / rl_file).exists()
            tasks.append(CampaignRemediationTask(
                task_id=t_rl_id,
                title=f"Create Rate Limiting filter component in {rl_file}",
                description="Implement request rate limiting and concurrency throttling filter with configurable burst threshold",
                operation_type="ADD_FILE" if is_new_rl else "MODIFY_FILE",
                target_files=[rl_file],
                related_finding_ids=group.finding_ids,
                dependencies=[],
                risk="MEDIUM",
                verification_requirements=["Component compiles cleanly", "Configurable requests per second"],
                rationale="Introduce defense-in-depth application rate limiting"
            ))
            if is_new_rl: new_files.append(rl_file)
            else: modified_files.append(rl_file)

            # Task 2: Register in security chain or apply to controller
            t_reg_id = f"task-rl-reg-{uuid.uuid4().hex[:6]}"
            tasks.append(CampaignRemediationTask(
                task_id=t_reg_id,
                title=f"Apply rate limiting protection to {target_file}",
                description=f"Register rate limiting filter or annotation protecting endpoints for findings: {', '.join(group.finding_ids)}",
                operation_type="MODIFY_FILE",
                target_files=[target_file],
                related_finding_ids=group.finding_ids,
                dependencies=[t_rl_id],
                risk="HIGH",
                verification_requirements=["Endpoints return HTTP 429 when rate limit exceeded"],
                rationale="Protect public endpoints from resource exhaustion"
            ))
            modified_files.append(target_file)

            manual_actions.append(
                "Configure edge reverse proxy (Cloudflare/Nginx/AWS WAF) for volumetric DDoS protection."
            )

        # Case 4: Broken Authentication / Authorization
        elif cat == "BROKEN_AUTHENTICATION_AUTHORIZATION":
            t_auth_id = f"task-auth-{uuid.uuid4().hex[:6]}"
            tasks.append(CampaignRemediationTask(
                task_id=t_auth_id,
                title=f"Add authorization checks to {target_file}",
                description=f"Enforce role validation or method-level authorization for findings: {', '.join(group.finding_ids)}",
                operation_type="MODIFY_FILE",
                target_files=[target_file],
                related_finding_ids=group.finding_ids,
                dependencies=[],
                risk="HIGH",
                verification_requirements=["Unauthorized requests return 401/403", "Authorized requests succeed"],
                rationale="Prevent unauthorized access to protected business logic"
            ))
            modified_files.append(target_file)

        # Case 5: Dependency Vulnerability
        elif cat == "DEPENDENCY_VULNERABILITY":
            for f in findings_in_group:
                t_dep_id = f"task-dep-{uuid.uuid4().hex[:6]}"
                tasks.append(CampaignRemediationTask(
                    task_id=t_dep_id,
                    title=f"Upgrade vulnerable dependency in {f.file_path}",
                    description=f"Update package version to secure release addressing {f.cve or f.rule_id}",
                    operation_type="MODIFY_FILE",
                    target_files=[f.file_path],
                    related_finding_ids=[f.finding_id],
                    dependencies=[],
                    risk="MEDIUM",
                    verification_requirements=["Build succeeds", "Regression tests pass with updated package"],
                    rationale="Eliminate known CVE in third-party library"
                ))
                modified_files.append(f.file_path)
                dependency_changes.append(f.file_path)

        # Case 6: Other / Isolated
        else:
            t_iso_id = f"task-iso-{uuid.uuid4().hex[:6]}"
            tasks.append(CampaignRemediationTask(
                task_id=t_iso_id,
                title=f"Remediate {cat} in {target_file}",
                description=f"Apply defensive remediation for finding(s): {', '.join(group.finding_ids)}",
                operation_type="MODIFY_FILE",
                target_files=[target_file],
                related_finding_ids=group.finding_ids,
                dependencies=[],
                risk="MEDIUM",
                verification_requirements=["Code compiles", "Security rescan confirms fix"],
                rationale=group.root_cause_summary
            ))
            modified_files.append(target_file)

    @classmethod
    def _topological_sort(cls, tasks: List[CampaignRemediationTask]) -> List[CampaignRemediationTask]:
        task_map = {t.task_id: t for t in tasks}
        in_degree = {t.task_id: 0 for t in tasks}
        graph = {t.task_id: [] for t in tasks}

        for t in tasks:
            for dep in t.dependencies:
                if dep in graph:
                    graph[dep].append(t.task_id)
                    in_degree[t.task_id] += 1

        queue = [tid for tid, deg in in_degree.items() if deg == 0]
        sorted_tasks = []

        while queue:
            curr = queue.pop(0)
            sorted_tasks.append(task_map[curr])
            for neighbor in graph.get(curr, []):
                in_degree[neighbor] -= 1
                if in_degree[neighbor] == 0:
                    queue.append(neighbor)

        # If cyclic or disconnected items remain, append them safely
        if len(sorted_tasks) < len(tasks):
            added_ids = {t.task_id for t in sorted_tasks}
            for t in tasks:
                if t.task_id not in added_ids:
                    sorted_tasks.append(t)

        return sorted_tasks

    @classmethod
    def _assess_campaign_risk(
        cls,
        tasks: List[CampaignRemediationTask],
        analysis: CampaignAnalysisResponse
    ) -> Tuple[str, bool]:
        high_risk_tasks = [t for t in tasks if t.risk in ("HIGH", "CRITICAL")]
        total_files = len(set([f for t in tasks for f in t.target_files]))

        if any(t.risk == "CRITICAL" for t in tasks) or total_files >= 6:
            return "CRITICAL", True
        elif len(high_risk_tasks) > 0 or total_files >= 3:
            return "HIGH", True
        elif any(t.risk == "MEDIUM" for t in tasks):
            return "MEDIUM", False
        return "LOW", False

    @classmethod
    def _suggest_test_file(cls, source_file: str, workspace_root: Path) -> str:
        p = Path(source_file)
        ext = p.suffix.lower()
        stem = p.stem

        if ext == ".java":
            # e.g. src/main/java/com/app/UserRepository.java -> src/test/java/com/app/UserRepositoryTest.java
            src_str = str(source_file).replace("\\", "/")
            if "src/main/java" in src_str:
                return src_str.replace("src/main/java", "src/test/java").replace(".java", "Test.java")
            return f"src/test/java/{stem}Test.java"
        elif ext in (".py", ".pyw"):
            return f"tests/test_{stem}.py"
        elif ext in (".ts", ".tsx", ".js", ".jsx"):
            return str(p.parent / f"{stem}.test{ext}").replace("\\", "/")
        return f"{stem}_test{ext}"

    @classmethod
    def _suggest_rate_limiter_file(cls, source_file: str, workspace_root: Path) -> str:
        ext = Path(source_file).suffix.lower()
        if ext == ".java":
            src_str = str(source_file).replace("\\", "/")
            if "src/main/java" in src_str:
                parent_dir = str(Path(source_file).parent).replace("\\", "/")
                return f"{parent_dir}/RateLimitingFilter.java"
            return "src/main/java/RateLimitingFilter.java"
        elif ext in (".py", ".pyw"):
            return "app/middleware/rate_limiter.py"
        elif ext in (".ts", ".js"):
            return "src/middleware/rateLimiter.ts"
        return "RateLimiter" + ext

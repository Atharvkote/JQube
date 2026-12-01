import uuid
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Set, Optional, Any, Tuple
from ..schemas.campaign_analysis import (
    NormalizedFinding, RootCauseAnalysisResult, CorrelatedFindingGroup,
    CampaignAnalysisResponse
)
from ..context.engine import RepositoryContextEngine
from ..context.knowledge_graph import RepositoryKnowledgeGraph
from ..context.security import WorkspaceSecurity

logger = logging.getLogger("ragent.workflow.root_cause_engine")

class FindingNormalizer:
    """
    Standardizes heterogeneous scanner findings (Semgrep, Trivy, Gitleaks, Checkov, OWASP ZAP)
    into a canonical internal representation while preserving original scanner records.
    """

    @classmethod
    def normalize(cls, raw: Dict[str, Any], commit_sha: Optional[str] = None) -> NormalizedFinding:
        fid = str(raw.get("finding_id") or raw.get("id") or f"find-{uuid.uuid4().hex[:8]}")
        scanner = str(raw.get("scanner") or raw.get("tool_name") or "jqube-scanner")
        rule_id = str(raw.get("rule_id") or raw.get("check_id") or raw.get("vulnerability_id") or "Vulnerability")
        severity = str(raw.get("severity") or "MEDIUM").upper()

        file_path = str(raw.get("file_path") or raw.get("filename") or "").replace("\\", "/").strip("/")
        start_line = int(raw.get("line_number") or raw.get("start_line") or raw.get("lineStart") or 1)
        end_line = int(raw.get("end_line") or raw.get("lineEnd") or start_line)

        # Categorize
        cat = "UNKNOWN"
        rule_lower = rule_id.lower()
        title_lower = str(raw.get("title") or "").lower()

        if any(k in rule_lower or k in title_lower for k in ("sql", "sqli", "injection")):
            cat = "SQL_INJECTION"
        elif any(k in rule_lower or k in title_lower for k in ("xss", "cross-site", "script")):
            cat = "CROSS_SITE_SCRIPTING"
        elif any(k in rule_lower or k in title_lower for k in ("secret", "key", "password", "token", "credential")):
            cat = "HARDCODED_SECRET"
        elif any(k in rule_lower or k in title_lower for k in ("auth", "jwt", "session", "permission", "rbac", "access")):
            cat = "BROKEN_AUTHENTICATION_AUTHORIZATION"
        elif any(k in rule_lower or k in title_lower for k in ("rate", "limit", "throttle", "ddos", "dos")):
            cat = "RATE_LIMITING_DOS"
        elif any(k in rule_lower or k in title_lower for k in ("deserialize", "deserialization", "pickle", "yaml.load")):
            cat = "INSECURE_DESERIALIZATION"
        elif any(k in rule_lower or k in title_lower for k in ("ssrf", "request forgery", "url")):
            cat = "SSRF"
        elif any(k in rule_lower or k in title_lower for k in ("cve", "dependency", "outdated", "vulnerable package")):
            cat = "DEPENDENCY_VULNERABILITY"

        cwe = raw.get("cwe") or raw.get("cweId")
        if not cwe:
            if cat == "SQL_INJECTION": cwe = "CWE-89"
            elif cat == "CROSS_SITE_SCRIPTING": cwe = "CWE-79"
            elif cat == "HARDCODED_SECRET": cwe = "CWE-798"
            elif cat == "BROKEN_AUTHENTICATION_AUTHORIZATION": cwe = "CWE-285"
            elif cat == "RATE_LIMITING_DOS": cwe = "CWE-770"
            elif cat == "INSECURE_DESERIALIZATION": cwe = "CWE-502"
            elif cat == "SSRF": cwe = "CWE-918"

        return NormalizedFinding(
            finding_id=fid,
            scanner=scanner,
            rule_id=rule_id,
            vulnerability_category=cat,
            severity=severity,
            confidence=float(raw.get("confidence") or 1.0),
            cwe=cwe,
            cve=raw.get("cve"),
            file_path=file_path,
            start_line=start_line,
            end_line=end_line,
            code_snippet=raw.get("code_snippet") or raw.get("snippet") or raw.get("metadataJson"),
            data_flow=raw.get("data_flow"),
            dependency_info=raw.get("dependency_info"),
            existing_remediation_guidance=raw.get("remediation_guidance") or raw.get("description"),
            commit_sha=commit_sha or raw.get("commit_sha"),
            raw_scanner_record=raw
        )

class CampaignRootCauseEngine:
    """
    Analyzes multiple normalized findings across a repository,
    correlates shared root causes, and returns structured causal models.
    """

    @classmethod
    def analyze_campaign(
        cls,
        campaign_id: str,
        workspace_path: str,
        raw_findings: List[Dict[str, Any]],
        commit_sha: Optional[str] = None
    ) -> CampaignAnalysisResponse:
        logger.info(f"[{campaign_id}] Running campaign root-cause analysis on {len(raw_findings)} findings...")
        snapshot = RepositoryContextEngine.index_repository(workspace_path, commit_sha=commit_sha)
        workspace_root = snapshot.workspace_path
        knowledge_graph: Optional[RepositoryKnowledgeGraph] = snapshot.knowledge_graph

        normalized: List[NormalizedFinding] = []
        for rf in raw_findings:
            normalized.append(FindingNormalizer.normalize(rf, commit_sha=commit_sha))

        rca_results: Dict[str, RootCauseAnalysisResult] = {}
        needs_investigation_count = 0

        # 1. Analyze each finding with repository context and knowledge graph
        for f in normalized:
            rca = cls._analyze_single_finding(f, workspace_root, knowledge_graph)
            rca_results[f.finding_id] = rca
            if rca.status == "NEEDS_INVESTIGATION":
                needs_investigation_count += 1

        # 2. Correlate related findings
        groups, opportunities = cls._correlate_findings(normalized, rca_results)

        return CampaignAnalysisResponse(
            campaign_id=campaign_id,
            total_findings=len(normalized),
            normalized_findings=normalized,
            root_cause_analyses=rca_results,
            correlated_groups=groups,
            needs_investigation_count=needs_investigation_count,
            shared_remediation_opportunities=opportunities,
            analysis_timestamp=datetime.now(timezone.utc).isoformat()
        )

    @classmethod
    def _analyze_single_finding(
        cls,
        f: NormalizedFinding,
        workspace_root: Path,
        kg: Optional[RepositoryKnowledgeGraph]
    ) -> RootCauseAnalysisResult:
        if not f.file_path:
            return RootCauseAnalysisResult(
                finding_id=f.finding_id,
                status="NEEDS_INVESTIGATION",
                root_cause="Finding lacks an associated source file path in scanner record. Manual triage required.",
                exploitability_assumptions=["Unverifiable without target source location"],
                affected_components=[],
                related_finding_ids=[],
                required_files=[],
                existing_controls=[],
                proposed_correction="Verify finding location in repository manually.",
                risks=["Cannot verify automatically"],
                verification_strategy="Manual triage",
                confidence=0.3,
                human_intervention_requirements=["Locate vulnerable file and confirm scanner report"]
            )

        target_file = workspace_root / f.file_path
        if not target_file.exists():
            return RootCauseAnalysisResult(
                finding_id=f.finding_id,
                status="NEEDS_INVESTIGATION",
                root_cause=f"Reported file '{f.file_path}' does not exist in workspace snapshot.",
                exploitability_assumptions=["File may have been moved, renamed, or deleted"],
                affected_components=[f.file_path],
                related_finding_ids=[],
                required_files=[f.file_path],
                existing_controls=[],
                proposed_correction="Verify file location or update scanner target revision.",
                risks=["Target file missing"],
                verification_strategy="Manual verification",
                confidence=0.2,
                human_intervention_requirements=["Locate missing file"]
            )

        # Graph inspection
        root_path = kg.get_root_cause_path(f.file_path, f.start_line) if kg else {}
        containing_symbol = root_path.get("containing_symbol")
        connected_eps = root_path.get("endpoints", [])
        connected_db = root_path.get("database_queries", [])
        connected_auth = root_path.get("authorization_controls", [])
        related_tests = root_path.get("related_tests", [])

        cat = f.vulnerability_category
        affected_comps = [f.file_path]
        if containing_symbol:
            affected_comps.append(containing_symbol)
        affected_comps.extend(connected_eps[:2])

        required_files = [f.file_path]
        if related_tests:
            required_files.extend(related_tests[:2])

        # Category-specific root-cause derivation
        if cat == "SQL_INJECTION":
            rc = f"Unsanitized user-controlled input interpolated directly into SQL query or dynamic query builder in {f.file_path}:{f.start_line}."
            corr = "Replace dynamic string concatenation with parameterized prepared statements or safe ORM criteria queries."
            assumptions = ["Attacker controls request parameter reaching query execution sink", "Database driver supports parameterized bindings"]
            risks = ["Altering query structure could affect dynamic sorting/filtering behavior"]
            v_strat = "Execute unit/integration tests with SQL injection payloads asserting parameter binding"

        elif cat == "CROSS_SITE_SCRIPTING":
            rc = f"Unencoded user-controlled input rendered directly into HTML/DOM response stream in {f.file_path}:{f.start_line}."
            corr = "Apply context-aware HTML entity encoding or frontend framework safe binding."
            assumptions = ["User input reflects in browser without sanitization"]
            risks = ["Over-escaping legitimate HTML content"]
            v_strat = "Assert XSS script vectors are encoded or rejected"

        elif cat == "HARDCODED_SECRET":
            rc = f"Sensitive credential or API key literal hardcoded in source file {f.file_path}:{f.start_line}."
            corr = "Extract secret literal to environment variable template and dynamic secret provider."
            assumptions = ["Secret literal is visible to repository readers and source archives"]
            risks = ["Application startup failure if dynamic environment variable is not supplied"]
            v_strat = "Verify credential literal removed from code and external configuration loaded"

        elif cat == "RATE_LIMITING_DOS":
            rc = f"Public endpoint handler in {f.file_path} lacks request rate limiting or concurrency throttling controls."
            corr = "Implement distributed or filter-based rate limiting with burst allowance."
            assumptions = ["Endpoint is publicly exposed and vulnerable to resource exhaustion"]
            risks = ["Legitimate high-volume clients may be throttled if thresholds are too strict"]
            v_strat = "Assert 429 Too Many Requests response after exceeding configured burst threshold"

        elif cat == "BROKEN_AUTHENTICATION_AUTHORIZATION":
            rc = f"Endpoint or service method in {f.file_path} missing authorization checks or role validation."
            corr = "Introduce method-level authorization annotation or security filter chain rule."
            assumptions = ["Unauthenticated or unauthorized callers can reach business logic"]
            risks = ["Breaking existing legitimate unauthenticated API clients"]
            v_strat = "Assert 401/403 response on unauthorized request and 200 on authorized request"

        elif cat == "DEPENDENCY_VULNERABILITY":
            rc = f"Outdated or vulnerable dependency version declared in {f.file_path}."
            corr = "Upgrade dependency manifest to minimum secure patched version."
            assumptions = ["Vulnerable code paths in dependency are reachable"]
            risks = ["Transitive dependency version conflicts or breaking API changes"]
            v_strat = "Run build and test suite with upgraded dependency version"

        else:
            rc = f"Security vulnerability identified by {f.scanner} in {f.file_path}:{f.start_line}."
            corr = f.existing_remediation_guidance or "Apply defensive security remediation."
            assumptions = ["Scanner finding is valid"]
            risks = ["Regression risk during code modification"]
            v_strat = "Rescan and automated test execution"

        return RootCauseAnalysisResult(
            finding_id=f.finding_id,
            status="ANALYZED",
            root_cause=rc,
            exploitability_assumptions=assumptions,
            affected_components=affected_comps,
            related_finding_ids=[],
            required_files=required_files,
            existing_controls=connected_auth,
            proposed_correction=corr,
            risks=risks,
            verification_strategy=v_strat,
            confidence=0.92,
            human_intervention_requirements=[]
        )

    @classmethod
    def _correlate_findings(
        cls,
        findings: List[NormalizedFinding],
        rca: Dict[str, RootCauseAnalysisResult]
    ) -> Tuple[List[CorrelatedFindingGroup], List[str]]:
        groups: List[CorrelatedFindingGroup] = []
        opportunities: List[str] = []

        # 1. Group by file and category
        by_file_and_cat: Dict[Tuple[str, str], List[NormalizedFinding]] = {}
        for f in findings:
            if rca.get(f.finding_id) and rca[f.finding_id].status == "ANALYZED":
                by_file_and_cat.setdefault((f.file_path, f.vulnerability_category), []).append(f)

        processed_finding_ids: Set[str] = set()

        for (file_path, cat), f_list in by_file_and_cat.items():
            if len(f_list) > 1:
                group_id = f"group-{uuid.uuid4().hex[:8]}"
                f_ids = [f.finding_id for f in f_list]
                processed_finding_ids.update(f_ids)

                reason = f"Multiple {cat} findings targeting identical file '{file_path}'"
                summary = f"Shared remediation in {file_path} addresses {len(f_list)} {cat} vulnerabilities simultaneously."
                strat = "SHARED_ABSTRACTION" if cat == "SQL_INJECTION" else "SHARED_MIDDLEWARE"

                groups.append(CorrelatedFindingGroup(
                    group_id=group_id,
                    correlation_reason=reason,
                    root_cause_summary=summary,
                    finding_ids=f_ids,
                    shared_fix_files=[file_path],
                    remediation_strategy=strat
                ))
                opportunities.append(
                    f"Consolidate {len(f_list)} {cat} findings in '{file_path}' into one unified code patch."
                )

        # 2. Correlate Hardcoded Secrets across files into centralized configuration
        secret_findings = [
            f for f in findings
            if f.vulnerability_category == "HARDCODED_SECRET" and f.finding_id not in processed_finding_ids
        ]
        if len(secret_findings) > 1:
            group_id = f"group-secrets-{uuid.uuid4().hex[:6]}"
            f_ids = [f.finding_id for f in secret_findings]
            processed_finding_ids.update(f_ids)
            groups.append(CorrelatedFindingGroup(
                group_id=group_id,
                correlation_reason="Multiple hardcoded credentials across repository",
                root_cause_summary="Centralize secret definitions into environment variables template (.env.example) and external configuration.",
                finding_ids=f_ids,
                shared_fix_files=[f.file_path for f in secret_findings] + [".env.example"],
                remediation_strategy="CENTRAL_CONFIG"
            ))
            opportunities.append(
                f"Extract {len(secret_findings)} secret literals into centralized environment template (.env.example)."
            )

        # 3. Correlate Dependency updates
        dep_findings = [
            f for f in findings
            if f.vulnerability_category == "DEPENDENCY_VULNERABILITY" and f.finding_id not in processed_finding_ids
        ]
        if len(dep_findings) > 1:
            group_id = f"group-deps-{uuid.uuid4().hex[:6]}"
            f_ids = [f.finding_id for f in dep_findings]
            processed_finding_ids.update(f_ids)
            shared_manifests = list(set([f.file_path for f in dep_findings]))
            groups.append(CorrelatedFindingGroup(
                group_id=group_id,
                correlation_reason="Multiple dependency vulnerabilities in common manifests",
                root_cause_summary="Batch dependency upgrades in project manifests to avoid cascading conflicts.",
                finding_ids=f_ids,
                shared_fix_files=shared_manifests,
                remediation_strategy="BATCH_DEPENDENCY_UPGRADE"
            ))
            opportunities.append(
                f"Batch {len(dep_findings)} dependency upgrades in manifests: {', '.join(shared_manifests)}."
            )

        # 4. Remaining isolated findings
        for f in findings:
            if f.finding_id not in processed_finding_ids:
                group_id = f"group-iso-{f.finding_id[:8]}"
                groups.append(CorrelatedFindingGroup(
                    group_id=group_id,
                    correlation_reason="Isolated finding requiring dedicated component remediation",
                    root_cause_summary=rca[f.finding_id].root_cause if f.finding_id in rca else "Isolated fix",
                    finding_ids=[f.finding_id],
                    shared_fix_files=[f.file_path] if f.file_path else [],
                    remediation_strategy="ISOLATED_FIX"
                ))

        # Update related_finding_ids on each RCA
        for group in groups:
            for fid in group.finding_ids:
                if fid in rca:
                    rca[fid].related_finding_ids = [other for other in group.finding_ids if other != fid]

        return groups, opportunities

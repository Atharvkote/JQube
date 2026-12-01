import uuid
from typing import List, Dict, Any, Optional
from pathlib import Path
from ..schemas.workflow import (
    RemediationPlan, ImplementationStep, OperationType
)
from ..schemas.analysis import AnalysisResponse
from .context import WorkflowContext

class RemediationPlanner:

    @classmethod
    def create_remediation_plan(
        cls,
        ctx: WorkflowContext,
        analysis: AnalysisResponse
    ) -> RemediationPlan:
        plan_id = f"plan-{uuid.uuid4().hex[:12]}"
        f = ctx.request.finding
        retrieved = ctx.retrieved_context or {}
        finding_ctx = retrieved.get("findingContext", {})

        target_file = (finding_ctx.get("affectedFile") or f.file_path or "").replace("\\", "/").strip("/")
        target_symbol = finding_ctx.get("containingSymbol") or getattr(analysis, "affected_symbol", None)

        rule_id = (f.rule_id or "").lower()
        title = (f.title or "").lower()

        # Determine target files and symbols
        target_files: List[str] = [target_file] if target_file else []
        affected_symbols: List[str] = [target_symbol] if target_symbol else []

        # Find corresponding test file from retrieved context
        test_file: Optional[str] = None
        for item in retrieved.get("retrievedItems", []):
            if item.get("relevance") == "RELATED_TEST":
                test_file = item.get("file_path")
                if test_file and test_file not in target_files:
                    target_files.append(test_file)
                break

        # Find corresponding configuration file from retrieved context
        config_file: Optional[str] = None
        for item in retrieved.get("retrievedItems", []):
            if item.get("relevance") == "RELEVANT_CONFIG":
                config_file = item.get("file_path")
                break

        # Build implementation steps
        steps: List[ImplementationStep] = []
        step_counter = 1

        # Step 1: Main code remediation
        main_op = OperationType.MODIFY_EXISTING_METHOD if target_symbol else OperationType.MODIFY_EXISTING_CLASS
        steps.append(ImplementationStep(
            step_id=f"step-{step_counter}",
            description=f"Refactor {target_symbol or 'affected logic'} in {target_file} to apply defensive remediation.",
            target_file=target_file,
            target_symbol=target_symbol,
            operation_type=main_op,
            rationale=analysis.root_cause,
            expected_change=analysis.proposed_changes_summary or analysis.recommended_fix,
            validation_requirements=[
                "Code adheres to language syntax standards",
                "Input parameterization or sanitization verified"
            ],
            dependencies=[],
            risk_level="MEDIUM"
        ))
        step_counter += 1

        # Step 2: Regression test step if test file identified
        if test_file:
            steps.append(ImplementationStep(
                step_id=f"step-{step_counter}",
                description=f"Add automated regression test asserting vulnerability neutralization in {test_file}.",
                target_file=test_file,
                target_symbol=f"test{target_symbol.capitalize()}" if target_symbol else "testRemediation",
                operation_type=OperationType.ADD_REGRESSION_TEST,
                rationale="Ensure security fix is asserted in automated CI test suite and future regressions are blocked.",
                expected_change="Introduce unit test asserting rejection or safe processing of malicious payloads.",
                validation_requirements=["Test compiles cleanly", "Test passes with remediated code"],
                dependencies=[f"step-1"],
                risk_level="LOW"
            ))
            step_counter += 1

        # Step 3: Secret remediation config step
        if "secret" in rule_id or "key" in title or "gitleaks" in (f.scanner or "").lower():
            steps.append(ImplementationStep(
                step_id=f"step-{step_counter}",
                description="Update environment configuration template to declare dynamic credential variable.",
                target_file=config_file or ".env.example",
                target_symbol=None,
                operation_type=OperationType.MODIFY_CONFIGURATION,
                rationale="Hardcoded credential removed from source; template must inform operators to provide secret dynamically.",
                expected_change="Add environment variable declaration without value.",
                validation_requirements=["No secret values committed to configuration"],
                dependencies=[f"step-1"],
                risk_level="LOW"
            ))
            if config_file and config_file not in target_files:
                target_files.append(config_file)
            step_counter += 1

        objective = f"Neutralize {f.title} ({f.rule_id}) in {target_file} via {analysis.recommended_fix[:80]}."

        return RemediationPlan(
            plan_id=plan_id,
            workflow_id=ctx.workflow_id,
            finding_id=f.finding_id or f.rule_id or "unknown-finding",
            objective=objective,
            root_cause_summary=analysis.root_cause,
            proposed_strategy=analysis.recommended_fix,
            implementation_steps=steps,
            target_files=target_files,
            affected_symbols=affected_symbols,
            required_context=[item.get("file_path") for item in retrieved.get("retrievedItems", []) if item.get("file_path")],
            dependencies=[d.get("name") for d in retrieved.get("dependencies", [])[:5]],
            regression_test_strategy="; ".join(analysis.verification_plan) if analysis.verification_plan else "Run unit test suite against remediated classes.",
            security_considerations=[
                "Neutralize untrusted input interpolation boundary",
                "Prevent secondary injection channels",
                "Ensure principle of least privilege"
            ],
            compatibility_considerations=analysis.regression_risks or ["Preserve public method signatures and return types"],
            expected_behavior="Target method processes legitimate inputs normally while strictly rejecting or parameterizing crafted exploit payloads.",
            potential_side_effects=analysis.regression_risks or [],
            risks=["Potential schema mismatch if parameterized query placeholders do not align with database columns"],
            assumptions=["Target method has available database connection context or framework helper"],
            unresolved_questions=[],
            confidence=analysis.confidence_score,
            requires_human_review=(analysis.confidence_score < 0.90 or f.severity.upper() == "CRITICAL")
        )

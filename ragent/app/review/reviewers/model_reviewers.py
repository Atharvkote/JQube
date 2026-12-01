import json
import logging
import re
import time
from typing import List, Optional, Dict, Any

from ...schemas.review import (
    ReviewerType, ReviewSeverity, ReviewerStatus, ReviewFinding, ReviewerResult
)
from ...agents.providers.provider_models import TaskType, RoutingContext
from ...agents.providers.provider_router import ProviderRouter
from ...agents.providers.base import AIProvider
from ...security.sanitizer import SecuritySanitizer
from .base import BaseReviewer
from ..review_context import ReviewContext

logger = logging.getLogger("ragent.review.model_reviewer")

class ModelReviewer(BaseReviewer):
    """
    Independent LLM-powered reviewer role.
    Routes review tasks through ProviderRouter with role-specific prompts and structured JSON parsing.
    """

    def __init__(self, reviewer_type: ReviewerType, model_name: Optional[str] = None):
        super().__init__(reviewer_type, model_name or "ai-model-reviewer")
        self.explicit_provider = model_name
        task_map = {
            ReviewerType.SECURITY: TaskType.SECURITY_REVIEW,
            ReviewerType.FUNCTIONAL: TaskType.FUNCTIONAL_REVIEW,
            ReviewerType.COMPATIBILITY: TaskType.COMPATIBILITY_REVIEW,
            ReviewerType.CODE_QUALITY: TaskType.CODE_QUALITY_REVIEW,
            ReviewerType.TEST_QUALITY: TaskType.TEST_QUALITY_REVIEW
        }
        self.task_type = task_map.get(reviewer_type, TaskType.SECURITY_REVIEW)
        self.provider: AIProvider = ProviderRouter.get_provider_for_task(self.task_type, self.explicit_provider)

    async def review(self, ctx: ReviewContext) -> ReviewerResult:
        start_time = time.time()
        reviewed_files = ctx.changed_files
        routing_ctx = RoutingContext(
            severity=ctx.finding.severity,
            vulnerability_category=ctx.finding.rule_id,
            affected_file_count=len(ctx.changed_files),
            is_security_critical=(self.reviewer_type == ReviewerType.SECURITY or ctx.finding.severity in ("CRITICAL", "HIGH"))
        )

        # Refresh provider binding with current context
        try:
            self.provider = ProviderRouter.get_provider_for_task(
                self.task_type, self.explicit_provider, routing_ctx
            )
        except Exception as e:
            return self.build_result(
                status=ReviewerStatus.SKIPPED,
                findings=[],
                summary=f"Model reviewer {self.reviewer_type.value} skipped: {str(e)}",
                reviewed_files=reviewed_files,
                start_time=start_time,
                warnings=[str(e)]
            )

        if not self.provider.is_available():
            return self.build_result(
                status=ReviewerStatus.SKIPPED,
                findings=[],
                summary=f"Model reviewer {self.reviewer_type.value} skipped: {self.provider.get_provider_name()} not available.",
                reviewed_files=reviewed_files,
                start_time=start_time,
                warnings=[f"Provider '{self.provider.get_provider_name()}' offline; deterministic reviewer suite authoritative."]
            )

        # Build independent review prompt
        prompt, system_prompt = self._build_prompt(ctx)
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt}
        ]

        warnings: List[str] = []
        # Check if reviewer shares underlying model with generator
        generator_model = getattr(ctx.patch_result, "model_provider", "") if hasattr(ctx, "patch_result") else ""
        if generator_model and (self.provider.get_model_name() in generator_model or "ollama" in generator_model.lower() and "ollama" in self.provider.get_provider_name().lower()):
            warnings.append(f"Model sharing detected: {self.reviewer_type.value} and generator utilize same underlying model family.")

        try:
            raw_response = await self.provider.chat(messages, temperature=0.1, format="json")
            findings, status, summary = self._parse_review_response(raw_response, ctx)

            res = self.build_result(
                status=status,
                findings=findings,
                summary=summary,
                reviewed_files=reviewed_files,
                start_time=start_time,
                warnings=warnings
            )
            res.reviewer_model = self.provider.get_provider_name()
            return res

        except Exception as e:
            logger.warning(f"Model review failed for {self.reviewer_type.value}: {e}")
            fail_res = self.build_result(
                status=ReviewerStatus.FAILED,
                findings=[],
                summary=f"Model reviewer error: {str(e)}",
                reviewed_files=reviewed_files,
                start_time=start_time,
                errors=[str(e)],
                warnings=warnings
            )
            fail_res.reviewer_model = self.provider.get_provider_name()
            return fail_res

    def _build_prompt(self, ctx: ReviewContext) -> tuple[str, str]:
        diff_snippets = []
        for chg in ctx.generated_changes:
            diff_snippets.append(f"File: {chg.file_path}\nDiff:\n{chg.unified_diff}\n")
        diff_text = "\n".join(diff_snippets)
        safe_diff = SecuritySanitizer.wrap_untrusted_context("candidate_patch", diff_text)

        system_prompt = (
            f"You are an independent, adversarial Senior {self.reviewer_type.value} Reviewer.\n"
            "Your objective is to critically evaluate proposed code changes and find flaws.\n"
            "Do NOT assume the changes are correct or secure.\n"
            "Return valid JSON matching this exact schema:\n"
            "{\n"
            '  "status": "PASSED" | "FAILED",\n'
            '  "summary": "Short summary of evaluation",\n'
            '  "findings": [\n'
            "    {\n"
            '      "title": "Finding title",\n'
            '      "description": "Explanation",\n'
            '      "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW",\n'
            '      "affected_file": "path/to/file",\n'
            '      "reasoning": "Technical reasoning",\n'
            '      "recommended_correction": "How to fix",\n'
            '      "blocking": true | false\n'
            "    }\n"
            "  ]\n"
            "}\n"
        )

        user_prompt = (
            f"Review this candidate patch for vulnerability {ctx.finding.rule_id} ({ctx.finding.severity}):\n"
            f"Remediation Objective: {ctx.plan.objective}\n"
            f"Candidate Changes:\n{safe_diff}\n"
        )
        return user_prompt, system_prompt

    def _parse_review_response(
        self,
        raw: str,
        ctx: ReviewContext
    ) -> tuple[List[ReviewFinding], ReviewerStatus, str]:
        cleaned = raw.strip()
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
            cleaned = re.sub(r"\s*```$", "", cleaned)
            cleaned = cleaned.strip()

        try:
            parsed = json.loads(cleaned, strict=False)
        except Exception:
            # Attempt regex extraction
            match = re.search(r"(\{[\s\S]*\})", cleaned)
            if match:
                parsed = json.loads(match.group(1), strict=False)
            else:
                raise ValueError(f"Model response was not valid JSON: {raw[:100]}")

        raw_status = str(parsed.get("status", "PASSED")).upper()
        status = ReviewerStatus.PASSED if raw_status == "PASSED" else ReviewerStatus.FAILED
        summary = parsed.get("summary", f"{self.reviewer_type.value} review completed.")

        findings: List[ReviewFinding] = []
        raw_findings = parsed.get("findings", [])
        if isinstance(raw_findings, list):
            for idx, rf in enumerate(raw_findings):
                if not isinstance(rf, dict):
                    continue
                sev_str = str(rf.get("severity", "MEDIUM")).upper()
                sev = ReviewSeverity[sev_str] if sev_str in ReviewSeverity.__members__ else ReviewSeverity.MEDIUM
                findings.append(
                    ReviewFinding(
                        finding_id=f"rf-model-{self.reviewer_type.value.lower()}-{idx + 1}",
                        reviewer_type=self.reviewer_type,
                        severity=sev,
                        category=f"{self.reviewer_type.value}_DEFECT",
                        title=rf.get("title", f"{self.reviewer_type.value} defect detected"),
                        description=rf.get("description", "Model identified defect."),
                        affected_file=rf.get("affected_file", ctx.finding.file_path or "unknown"),
                        reasoning=rf.get("reasoning", "Identified by independent model evaluation."),
                        recommended_correction=rf.get("recommended_correction", "Refactor to conform with standards."),
                        blocking=bool(rf.get("blocking", sev in (ReviewSeverity.CRITICAL, ReviewSeverity.HIGH)))
                    )
                )

        if any(f.blocking for f in findings):
            status = ReviewerStatus.FAILED

        return findings, status, summary


def get_model_reviewers(model_provider: Optional[str] = None) -> List[BaseReviewer]:
    """Returns the suite of 5 model-driven reviewers mapped to specialized perspectives."""
    return [
        ModelReviewer(ReviewerType.SECURITY, model_provider),
        ModelReviewer(ReviewerType.FUNCTIONAL, model_provider),
        ModelReviewer(ReviewerType.COMPATIBILITY, model_provider),
        ModelReviewer(ReviewerType.CODE_QUALITY, model_provider),
        ModelReviewer(ReviewerType.TEST_QUALITY, model_provider)
    ]

import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Dict, Optional, Callable, Awaitable, Any, Tuple
from ...config import settings
from .base import AIProvider
from .provider_models import (
    TaskType, ProviderType, ModelCapability, ModelRouteConfig,
    RoutingContext, ModelInvocationProvenance, TaskComplexity
)
from .provider_registry import ProviderRegistry

logger = logging.getLogger("ragent.providers.router")

class ProviderRoutingError(Exception):
    """Raised when routing fails or no acceptable provider is available."""
    pass

class LocalOnlyPolicyViolation(ProviderRoutingError):
    """Raised when a cloud provider invocation is attempted under AI_LOCAL_ONLY mode."""
    pass


class ProviderRouter:
    """
    Centralized Intelligent Model Router for R-Agent.
    Enforces task-specific routing, risk-adaptive model selection,
    hardware-budgeted local concurrency, and strict privacy/local-only constraints.
    """

    @classmethod
    def get_route_for_task(
        cls,
        task_type: TaskType,
        context: Optional[RoutingContext] = None
    ) -> ModelRouteConfig:
        """
        Resolves the preferred and fallback providers and models for a given task,
        evaluating environment configuration, risk level, and local-only rules.
        """
        # 1. Base configured routes based on policy
        base_routes: Dict[TaskType, Tuple[str, str, Optional[str], Optional[str]]] = {
            TaskType.REPOSITORY_ANALYSIS: (
                settings.ai_repository_provider, settings.ollama_default_model,
                settings.ai_fallback_provider, settings.gemini_model
            ),
            TaskType.REMEDIATION_PLANNING: (
                settings.ai_remediation_planning_provider, settings.ollama_default_model,
                settings.ai_fallback_provider, settings.gemini_model
            ),
            TaskType.CODE_GENERATION: (
                settings.ai_generation_provider, settings.ollama_code_model or settings.ollama_default_model,
                settings.ai_fallback_provider, settings.gemini_model
            ),
            TaskType.PATCH_CORRECTION: (
                settings.ai_correction_provider, settings.ollama_code_model or settings.ollama_default_model,
                settings.ai_fallback_provider, settings.gemini_model
            ),
            TaskType.COMPATIBILITY_REVIEW: (
                settings.ai_compatibility_review_provider, settings.ollama_review_model or settings.ollama_default_model,
                settings.ai_fallback_provider, settings.gemini_model
            ),
            TaskType.CODE_QUALITY_REVIEW: (
                settings.ai_code_quality_review_provider, settings.ollama_review_model or settings.ollama_default_model,
                settings.ai_fallback_provider, settings.gemini_model
            ),
            TaskType.SECURITY_ANALYSIS: (
                settings.ai_security_analysis_provider, settings.gemini_model,
                "ollama", settings.ollama_analysis_model or settings.ollama_default_model
            ),
            TaskType.SECURITY_REVIEW: (
                settings.ai_security_review_provider, settings.gemini_model,
                "ollama", settings.ollama_review_model or settings.ollama_default_model
            ),
            TaskType.FUNCTIONAL_REVIEW: (
                settings.ai_functional_review_provider, settings.gemini_model,
                "ollama", settings.ollama_review_model or settings.ollama_default_model
            ),
            TaskType.TEST_QUALITY_REVIEW: (
                settings.ai_test_quality_review_provider, settings.gemini_model,
                "ollama", settings.ollama_review_model or settings.ollama_default_model
            ),
            TaskType.VERIFICATION_FEEDBACK_ANALYSIS: (
                settings.ai_verification_feedback_provider, settings.ollama_default_model,
                settings.ai_fallback_provider, settings.gemini_model
            )
        }

        pref_p_str, pref_m, fall_p_str, fall_m = base_routes.get(
            task_type,
            (settings.ai_default_provider, settings.ollama_default_model, settings.ai_fallback_provider, settings.gemini_model)
        )

        pref_p = ProviderType(pref_p_str.lower())
        fall_p = ProviderType(fall_p_str.lower()) if fall_p_str else None

        # 2. Risk-Adaptive Selection
        if context:
            is_critical = (
                context.severity in ("CRITICAL", "HIGH")
                or context.is_security_critical
                or (context.affected_file_count > 1 and context.has_cross_file_dependencies)
                or context.attempt_number > 1
            )
            is_simple = (
                context.severity in ("LOW", "INFO")
                or context.vulnerability_category in ("CONFIG", "DOCS")
                or (context.affected_file_count == 1 and not context.is_security_critical and context.attempt_number == 1)
            )

            if is_simple and not settings.ai_local_only:
                # Keep simple changes local to conserve API quotas and reduce latency
                pref_p = ProviderType.OLLAMA
                pref_m = settings.ollama_default_model

            elif is_critical and not settings.ai_local_only:
                # Escalate security-critical or multi-file reasoning tasks to Gemini if available
                if task_type in (
                    TaskType.SECURITY_ANALYSIS,
                    TaskType.SECURITY_REVIEW,
                    TaskType.CODE_GENERATION,
                    TaskType.PATCH_CORRECTION
                ):
                    gemini = ProviderRegistry.get_gemini_provider()
                    if gemini.is_available():
                        pref_p = ProviderType.GEMINI
                        pref_m = settings.gemini_model
                        fall_p = ProviderType.OLLAMA
                        fall_m = settings.ollama_default_model

        # 3. Privacy and Local-Only Enforcement (HARD GUARANTEE)
        if settings.ai_local_only:
            if pref_p == ProviderType.GEMINI:
                logger.info(f"Local-only mode active: overriding {task_type.value} preferred provider from Gemini to Ollama.")
                pref_p = ProviderType.OLLAMA
                pref_m = settings.ollama_default_model
            fall_p = ProviderType.HEURISTIC
            fall_m = "deterministic-heuristics"

        # 4. Respect fallback toggle
        if not settings.ai_enable_fallback:
            fall_p = None
            fall_m = None

        return ModelRouteConfig(
            task_type=task_type,
            preferred_provider=pref_p,
            preferred_model=pref_m,
            fallback_provider=fall_p,
            fallback_model=fall_m,
            allow_heuristic_fallback=True
        )

    @classmethod
    def get_provider_for_task(
        cls,
        task_type: TaskType,
        explicit_provider: Optional[str] = None,
        context: Optional[RoutingContext] = None
    ) -> AIProvider:
        """
        Resolves the appropriate AIProvider for a specific task.
        """
        if explicit_provider:
            exp_str = explicit_provider.lower().strip()
            if settings.ai_local_only and exp_str in ("gemini", "google-gemini", "cloud"):
                raise LocalOnlyPolicyViolation("Cloud provider 'gemini' is strictly forbidden when AI_LOCAL_ONLY is enabled.")
            return ProviderRegistry.get_provider(exp_str)

        route = cls.get_route_for_task(task_type, context)
        provider = ProviderRegistry.get_provider(route.preferred_provider, route.preferred_model)

        # Check availability
        if provider.is_available():
            return provider

        # Fallback resolution
        if route.fallback_provider and settings.ai_enable_fallback:
            fallback = ProviderRegistry.get_provider(route.fallback_provider, route.fallback_model)
            if fallback.is_available():
                logger.warning(
                    f"[{task_type.value}] Preferred provider '{route.preferred_provider.value}' unavailable. "
                    f"Falling back to '{route.fallback_provider.value}' ({route.fallback_model})."
                )
                return fallback

        # Fallback to heuristic if permitted
        if route.allow_heuristic_fallback:
            logger.info(f"[{task_type.value}] All AI providers unavailable. Falling back to expert heuristics.")
            return ProviderRegistry.get_heuristic_provider()

        raise ProviderRoutingError(f"No available provider could be resolved for task {task_type.value}.")

    @classmethod
    async def execute_task(
        cls,
        task_type: TaskType,
        action: Callable[[AIProvider], Awaitable[Any]],
        context: Optional[RoutingContext] = None,
        explicit_provider: Optional[str] = None,
        workflow_id: Optional[str] = None
    ) -> Tuple[Any, ModelInvocationProvenance]:
        """
        Executes a task action with automatic failover, timing, and full provenance tracking.
        """
        corr_id = f"inv-{uuid.uuid4().hex[:12]}"
        route = cls.get_route_for_task(task_type, context)
        pref_name = explicit_provider or route.preferred_provider.value
        pref_model = route.preferred_model

        provider = cls.get_provider_for_task(task_type, explicit_provider, context)
        is_fallback = (provider.get_provider_name() != f"{pref_name} ({pref_model})") and ("heuristic" not in pref_name.lower())
        fallback_reason = None

        start_time_iso = datetime.now(timezone.utc).isoformat()
        t0 = time.time()

        try:
            result = await action(provider)
            latency_ms = (time.time() - t0) * 1000.0
            end_time_iso = datetime.now(timezone.utc).isoformat()

            prov = ModelInvocationProvenance(
                workflow_id=workflow_id,
                task_type=task_type,
                provider=provider.get_provider_name(),
                actual_model=provider.get_model_name(),
                requested_model=pref_model,
                routing_reason=f"Resolved via policy for {task_type.value}",
                is_fallback=is_fallback,
                fallback_reason=fallback_reason,
                attempt_number=context.attempt_number if context else 1,
                start_time=start_time_iso,
                completion_time=end_time_iso,
                latency_ms=latency_ms,
                success=True,
                correlation_id=corr_id
            )
            return result, prov

        except Exception as primary_err:
            logger.warning(f"[{task_type.value}] Primary provider execution failed: {primary_err}")

            # Check if fallback allowed
            if (
                settings.ai_enable_fallback
                and route.fallback_provider
                and not explicit_provider
            ):
                fallback_reason = str(primary_err)[:200]
                try:
                    fallback_provider = ProviderRegistry.get_provider(
                        route.fallback_provider, route.fallback_model
                    )
                    if fallback_provider.is_available():
                        logger.info(f"[{task_type.value}] Executing fallback with {fallback_provider.get_provider_name()}...")
                        fb_res = await action(fallback_provider)
                        latency_ms = (time.time() - t0) * 1000.0
                        end_time_iso = datetime.now(timezone.utc).isoformat()

                        prov = ModelInvocationProvenance(
                            workflow_id=workflow_id,
                            task_type=task_type,
                            provider=fallback_provider.get_provider_name(),
                            actual_model=fallback_provider.get_model_name(),
                            requested_model=pref_model,
                            routing_reason=f"Fallback after {pref_name} failure",
                            is_fallback=True,
                            fallback_reason=fallback_reason,
                            attempt_number=context.attempt_number if context else 1,
                            start_time=start_time_iso,
                            completion_time=end_time_iso,
                            latency_ms=latency_ms,
                            success=True,
                            correlation_id=corr_id
                        )
                        return fb_res, prov
                except Exception as fb_err:
                    logger.error(f"[{task_type.value}] Fallback provider also failed: {fb_err}")

            # Final check: heuristic fallback if permitted
            if route.allow_heuristic_fallback and not (context and context.is_security_critical and task_type == TaskType.SECURITY_REVIEW):
                try:
                    heur = ProviderRegistry.get_heuristic_provider()
                    logger.info(f"[{task_type.value}] Executing terminal heuristic fallback...")
                    h_res = await action(heur)
                    latency_ms = (time.time() - t0) * 1000.0
                    end_time_iso = datetime.now(timezone.utc).isoformat()

                    prov = ModelInvocationProvenance(
                        workflow_id=workflow_id,
                        task_type=task_type,
                        provider=heur.get_provider_name(),
                        actual_model=heur.get_model_name(),
                        requested_model=pref_model,
                        routing_reason="Terminal heuristic fallback after AI errors",
                        is_fallback=True,
                        fallback_reason=f"AI failure: {primary_err}",
                        attempt_number=context.attempt_number if context else 1,
                        start_time=start_time_iso,
                        completion_time=end_time_iso,
                        latency_ms=latency_ms,
                        success=True,
                        correlation_id=corr_id
                    )
                    return h_res, prov
                except Exception:
                    pass

            # Reraise if no fallback succeeded
            latency_ms = (time.time() - t0) * 1000.0
            end_time_iso = datetime.now(timezone.utc).isoformat()
            prov = ModelInvocationProvenance(
                workflow_id=workflow_id,
                task_type=task_type,
                provider=provider.get_provider_name(),
                actual_model=provider.get_model_name(),
                requested_model=pref_model,
                routing_reason="Failed execution",
                is_fallback=is_fallback,
                fallback_reason=fallback_reason,
                attempt_number=context.attempt_number if context else 1,
                start_time=start_time_iso,
                completion_time=end_time_iso,
                latency_ms=latency_ms,
                success=False,
                error_message=str(primary_err)[:200],
                correlation_id=corr_id
            )
            raise primary_err

    @classmethod
    def get_routing_table(cls) -> Dict[str, ModelRouteConfig]:
        """
        Returns the entire active routing configuration table across all 11 task types.
        """
        return {
            task.value: cls.get_route_for_task(task)
            for task in TaskType
        }

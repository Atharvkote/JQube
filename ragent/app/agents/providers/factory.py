from typing import Optional
from .base import AIProvider
from .provider_models import TaskType, RoutingContext
from .provider_registry import ProviderRegistry
from .provider_router import ProviderRouter
from ...config import settings

def get_ai_provider(
    provider_name: Optional[str] = None,
    task_type: Optional[TaskType] = None,
    context: Optional[RoutingContext] = None
) -> AIProvider:
    """
    Central provider resolution entrypoint.
    Backwards-compatible with legacy callers while routing through ProviderRouter.
    """
    if task_type:
        return ProviderRouter.get_provider_for_task(
            task_type=task_type,
            explicit_provider=provider_name,
            context=context
        )

    if provider_name:
        return ProviderRegistry.get_provider(provider_name)

    # Default to configured default provider
    return ProviderRegistry.get_provider(settings.ai_default_provider)

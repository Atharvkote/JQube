from typing import Set, Dict
from ..schemas.workflow import WorkflowStatus, StageName

class InvalidStateTransitionError(Exception):
    """Raised when an illegal workflow state transition is attempted."""
    pass

# Formal state machine mapping: current_state -> set of legal target states
LEGAL_TRANSITIONS: Dict[WorkflowStatus, Set[WorkflowStatus]] = {
    WorkflowStatus.CREATED: {
        WorkflowStatus.CONTEXT_ACQUISITION,
        WorkflowStatus.FAILED,
        WorkflowStatus.CANCELLED
    },
    WorkflowStatus.CONTEXT_ACQUISITION: {
        WorkflowStatus.ANALYZING,
        WorkflowStatus.FAILED,
        WorkflowStatus.BLOCKED,
        WorkflowStatus.CANCELLED
    },
    WorkflowStatus.ANALYZING: {
        WorkflowStatus.PLANNING,
        WorkflowStatus.FAILED,
        WorkflowStatus.BLOCKED,
        WorkflowStatus.CANCELLED
    },
    WorkflowStatus.PLANNING: {
        WorkflowStatus.VALIDATING_PLAN,
        WorkflowStatus.FAILED,
        WorkflowStatus.BLOCKED,
        WorkflowStatus.CANCELLED
    },
    WorkflowStatus.VALIDATING_PLAN: {
        WorkflowStatus.READY_FOR_EXECUTION,
        WorkflowStatus.BLOCKED,
        WorkflowStatus.FAILED,
        WorkflowStatus.CANCELLED
    },
    WorkflowStatus.READY_FOR_EXECUTION: {
        WorkflowStatus.EXECUTION_COORDINATION,
        WorkflowStatus.BLOCKED,
        WorkflowStatus.CANCELLED
    },
    WorkflowStatus.EXECUTION_COORDINATION: {
        WorkflowStatus.COMPLETED,
        WorkflowStatus.FAILED,
        WorkflowStatus.BLOCKED,
        WorkflowStatus.CANCELLED
    },
    # Terminal states - no transitions out allowed
    WorkflowStatus.COMPLETED: set(),
    WorkflowStatus.FAILED: set(),
    WorkflowStatus.CANCELLED: set(),
    WorkflowStatus.BLOCKED: set(),
}

TERMINAL_STATES: Set[WorkflowStatus] = {
    WorkflowStatus.COMPLETED,
    WorkflowStatus.FAILED,
    WorkflowStatus.CANCELLED,
    WorkflowStatus.BLOCKED
}

def can_transition(current: WorkflowStatus, next_state: WorkflowStatus) -> bool:
    allowed = LEGAL_TRANSITIONS.get(current, set())
    return next_state in allowed

def validate_transition(current: WorkflowStatus, next_state: WorkflowStatus) -> None:
    if not can_transition(current, next_state):
        raise InvalidStateTransitionError(
            f"Illegal workflow state transition from {current.value} to {next_state.value}. "
            f"Allowed transitions: {[s.value for s in LEGAL_TRANSITIONS.get(current, set())]}"
        )

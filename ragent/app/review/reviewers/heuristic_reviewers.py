from typing import List
from .base import BaseReviewer
from .security_reviewer import SecurityReviewer
from .functional_reviewer import FunctionalReviewer
from .compatibility_reviewer import CompatibilityReviewer
from .code_quality_reviewer import CodeQualityReviewer
from .test_quality_reviewer import TestQualityReviewer

def get_mandatory_heuristic_reviewers() -> List[BaseReviewer]:
    """Returns the complete suite of 5 mandatory deterministic reviewers."""
    return [
        SecurityReviewer(),
        FunctionalReviewer(),
        CompatibilityReviewer(),
        CodeQualityReviewer(),
        TestQualityReviewer()
    ]

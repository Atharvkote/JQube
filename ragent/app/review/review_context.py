from pathlib import Path
from typing import List, Dict, Optional, Any
from ..schemas.analysis import FindingContext
from ..schemas.workflow import RemediationPlan
from ..schemas.generation import GeneratedFileChange, PatchGenerationResult

class ReviewContext:
    """
    Encapsulates all relevant artifacts and inputs required by independent reviewers.
    Maintains strict read-only access to repository baseline and generated patch revision.
    """

    def __init__(
        self,
        workflow_id: str,
        patch_result: PatchGenerationResult,
        finding: FindingContext,
        plan: RemediationPlan,
        workspace_root: Path,
        review_round: int = 1
    ):
        self.workflow_id = workflow_id
        self.patch_result = patch_result
        self.generation_id = patch_result.generation_id
        self.finding = finding
        self.plan = plan
        self.workspace_root = Path(workspace_root).resolve()
        self.base_commit_sha = patch_result.base_commit_sha
        self.patch_hash = patch_result.patch_hash
        self.review_round = review_round

        self._changes_by_file: Dict[str, GeneratedFileChange] = {
            c.file_path.replace("\\", "/").strip("/"): c
            for c in patch_result.generated_file_changes
        }

    @property
    def changed_files(self) -> List[str]:
        return list(self._changes_by_file.keys())

    @property
    def generated_changes(self) -> List[GeneratedFileChange]:
        return list(self._changes_by_file.values())

    def get_change_by_file(self, file_path: str) -> Optional[GeneratedFileChange]:
        normalized = file_path.replace("\\", "/").strip("/")
        return self._changes_by_file.get(normalized)

    def get_original_content(self, file_path: str) -> Optional[str]:
        c = self.get_change_by_file(file_path)
        if c and hasattr(c, "original_content"):
            return getattr(c, "original_content")
        # Try reading from disk safely if unchanged
        disk_path = self.workspace_root / file_path
        if disk_path.exists() and disk_path.is_file():
            try:
                return disk_path.read_text(encoding="utf-8", errors="replace")
            except Exception:
                return None
        return None

    def get_generated_content(self, file_path: str) -> Optional[str]:
        c = self.get_change_by_file(file_path)
        return c.generated_content if c else None

    def get_diff(self, file_path: str) -> Optional[str]:
        c = self.get_change_by_file(file_path)
        return c.unified_diff if c else None

    def is_multi_file(self) -> bool:
        return len(self._changes_by_file) > 1

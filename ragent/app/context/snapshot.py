import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Any
from .models import FileNode, ProjectOverview, DependencyItem, ConfigurationItem
from .symbol_index import SymbolIndex
from ..config import settings

class RepositorySnapshot:

    def __init__(
        self,
        workspace_path: Path,
        commit_sha: Optional[str] = None,
        repository_id: Optional[str] = None
    ):
        self.workspace_path = workspace_path
        self.repository_id = repository_id
        self.commit_sha = commit_sha or self._read_git_commit_sha(workspace_path)
        self.indexed_at = datetime.now(timezone.utc).isoformat()
        self.created_epoch = time.time()
        self.schema_version = "1.0.0"
        self.status = "COMPLETED"

        self.nodes: List[FileNode] = []
        self.overview: Optional[ProjectOverview] = None
        self.symbol_index: SymbolIndex = SymbolIndex()
        self.dependencies: List[DependencyItem] = []
        self.configurations: List[ConfigurationItem] = []
        self.stats: Dict[str, Any] = {}
        self.knowledge_graph: Optional[Any] = None
        self.fingerprint: Optional[Any] = None

    def is_stale(self, expected_commit_sha: Optional[str] = None) -> bool:
        # Check TTL
        if (time.time() - self.created_epoch) > settings.context_cache_ttl_seconds:
            return True

        # Check commit mismatch
        if expected_commit_sha and self.commit_sha:
            if expected_commit_sha.lower() != self.commit_sha.lower():
                return True

        return False

    @classmethod
    def _read_git_commit_sha(cls, workspace_root: Path) -> Optional[str]:
        git_dir = workspace_root / ".git"
        if not git_dir.exists():
            return None

        head_file = git_dir / "HEAD"
        if not head_file.exists():
            return None

        try:
            with open(head_file, "r", encoding="utf-8", errors="replace") as f:
                head_content = f.read().strip()

            if head_content.startswith("ref:"):
                ref_relative = head_content.replace("ref:", "").strip()
                ref_file = git_dir / ref_relative
                if ref_file.exists():
                    with open(ref_file, "r", encoding="utf-8", errors="replace") as f:
                        return f.read().strip()
                # Check packed-refs
                packed_refs = git_dir / "packed-refs"
                if packed_refs.exists():
                    with open(packed_refs, "r", encoding="utf-8", errors="replace") as f:
                        for line in f:
                            line = line.strip()
                            if line and not line.startswith("#") and not line.startswith("^"):
                                parts = line.split()
                                if len(parts) >= 2 and parts[1] == ref_relative:
                                    return parts[0]
            elif len(head_content) in {40, 64}:
                return head_content
        except Exception:
            pass

        return None

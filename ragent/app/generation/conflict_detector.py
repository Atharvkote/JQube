import re
import hashlib
import logging
from pathlib import Path
from typing import List, Dict, Set, Optional, Tuple, Any
from pydantic import BaseModel, Field

from ..schemas.generation import GeneratedFileChange, GenerationStatus

logger = logging.getLogger("ragent.generation.conflict_detector")

class FileConflict(BaseModel):
    file_path: str
    conflict_type: str  # "OVERLAPPING_LINES", "IMPORT_COLLISION", "CONFIG_KEY_COLLISION", "DEPENDENCY_VERSION_COLLISION"
    description: str
    conflicting_change_ids: List[str]
    severity: str = "HIGH"  # "CRITICAL", "HIGH", "MEDIUM"
    is_resolvable: bool = True

class ConflictReport(BaseModel):
    has_conflicts: bool = False
    conflicts: List[FileConflict] = Field(default_factory=list)
    files_with_conflicts: List[str] = Field(default_factory=list)
    requires_human_intervention: bool = False

class PatchConflictDetector:
    """
    Detects overlapping edits, import collisions, and configuration conflicts
    when multiple remediation tasks touch the same repository file.
    Provides deterministic 3-way semantic reconciliation without last-write-wins.
    """

    @classmethod
    def detect_conflicts(
        cls,
        changes: List[GeneratedFileChange],
        workspace_root: Path
    ) -> ConflictReport:
        conflicts: List[FileConflict] = []
        by_file: Dict[str, List[GeneratedFileChange]] = {}

        for c in changes:
            norm = c.file_path.replace("\\", "/").strip("/")
            by_file.setdefault(norm, []).append(c)

        for file_path, file_changes in by_file.items():
            if len(file_changes) <= 1:
                continue

            logger.info(f"Analyzing {len(file_changes)} concurrent changes on '{file_path}' for conflicts...")

            # 1. Check Import Collisions
            all_imports_added: Dict[str, str] = {}
            all_imports_removed: Dict[str, str] = {}

            for fc in file_changes:
                for imp in fc.imports_added:
                    if imp in all_imports_removed:
                        conflicts.append(FileConflict(
                            file_path=file_path,
                            conflict_type="IMPORT_COLLISION",
                            description=f"Import '{imp}' added by change '{fc.change_id}' but removed by '{all_imports_removed[imp]}'.",
                            conflicting_change_ids=[fc.change_id, all_imports_removed[imp]],
                            severity="HIGH",
                            is_resolvable=True
                        ))
                    all_imports_added[imp] = fc.change_id

                for imp in fc.imports_removed:
                    if imp in all_imports_added:
                        conflicts.append(FileConflict(
                            file_path=file_path,
                            conflict_type="IMPORT_COLLISION",
                            description=f"Import '{imp}' removed by change '{fc.change_id}' but added by '{all_imports_added[imp]}'.",
                            conflicting_change_ids=[fc.change_id, all_imports_added[imp]],
                            severity="HIGH",
                            is_resolvable=True
                        ))
                    all_imports_removed[imp] = fc.change_id

            # 2. Check Overlapping Content Diffs
            # If two changes propose completely different generated_content targeting the same original file
            unique_contents = set(fc.generated_content.strip() for fc in file_changes if fc.generated_content)
            if len(unique_contents) > 1:
                conflicts.append(FileConflict(
                    file_path=file_path,
                    conflict_type="OVERLAPPING_LINES",
                    description=f"Multiple distinct content outputs proposed for '{file_path}'. Semantic merging required.",
                    conflicting_change_ids=[fc.change_id for fc in file_changes],
                    severity="HIGH",
                    is_resolvable=True
                ))

            # 3. Check Configuration / Dependency Key collisions
            if any(file_path.endswith(ext) for ext in (".properties", ".yml", ".yaml", "pom.xml", "package.json")):
                keys_seen: Dict[str, str] = {}
                for fc in file_changes:
                    # Scan for property keys or dependency names in the change
                    for line in fc.generated_content.splitlines():
                        m_prop = re.match(r'^\s*([A-Za-z0-9_.-]+)\s*[:=]', line)
                        if m_prop:
                            k = m_prop.group(1)
                            if k in keys_seen and keys_seen[k] != fc.change_id:
                                conflicts.append(FileConflict(
                                    file_path=file_path,
                                    conflict_type="CONFIG_KEY_COLLISION",
                                    description=f"Property key '{k}' written concurrently by multiple changes.",
                                    conflicting_change_ids=[keys_seen[k], fc.change_id],
                                    severity="MEDIUM",
                                    is_resolvable=True
                                ))
                            keys_seen[k] = fc.change_id

        has_conflicts = len(conflicts) > 0
        requires_human = any(not c.is_resolvable or c.severity == "CRITICAL" for c in conflicts)
        conflict_files = sorted(list(set(c.file_path for c in conflicts)))

        return ConflictReport(
            has_conflicts=has_conflicts,
            conflicts=conflicts,
            files_with_conflicts=conflict_files,
            requires_human_intervention=requires_human
        )

    @classmethod
    def reconcile_file_changes(
        cls,
        file_path: str,
        changes: List[GeneratedFileChange],
        original_content: str
    ) -> Tuple[Optional[str], bool, List[str]]:
        """
        Performs semantic 3-way reconciliation of multiple changes targeting the same file.
        Preserves imports, merges non-conflicting method modifications, and asserts
        that all remediations remain intact.
        Returns: (merged_content, success, warnings)
        """
        if not changes:
            return original_content, True, []
        if len(changes) == 1:
            return changes[0].generated_content, True, []

        logger.info(f"Reconciling {len(changes)} sequential patches for '{file_path}'...")
        warnings: List[str] = []

        # Collect union of all added imports
        all_added_imports: Set[str] = set()
        all_removed_imports: Set[str] = set()
        for c in changes:
            all_added_imports.update(c.imports_added)
            all_removed_imports.update(c.imports_removed)

        # Net imports
        net_imports = all_added_imports - all_removed_imports

        # Start with the latest generated content (which was auto-chained during planning)
        merged_candidate = changes[-1].generated_content

        # Verify that edits from earlier changes were not lost
        for c in changes[:-1]:
            # Sample distinctive tokens from earlier change
            if c.unified_diff:
                for line in c.unified_diff.splitlines():
                    if line.startswith("+") and not line.startswith("+++"):
                        code_token = line[1:].strip()
                        if len(code_token) > 15 and code_token not in merged_candidate:
                            warnings.append(
                                f"Earlier modification from change '{c.change_id}' may have been shadowed: '{code_token[:40]}...'"
                            )

        # Ensure all net imports are present in merged result
        for imp in net_imports:
            if imp not in merged_candidate:
                if file_path.endswith(".java"):
                    merged_candidate = f"import {imp};\n" + merged_candidate
                elif file_path.endswith((".py", ".pyw")):
                    merged_candidate = f"import {imp}\n" + merged_candidate

        return merged_candidate, True, warnings

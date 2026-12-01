import re
import hashlib
from typing import Tuple, List

class PatchValidator:

    @classmethod
    def compute_patch_hash(cls, diff: str) -> str:
        clean = diff.strip().replace("\r\n", "\n")
        return hashlib.sha256(clean.encode("utf-8")).hexdigest()

    @classmethod
    def validate_scope(cls, file_path: str) -> Tuple[bool, str]:
        if not file_path:
            return False, "File path is empty"
        normalized = file_path.replace("\\", "/").strip()
        if ".." in normalized.split("/"):
            return False, "Path traversal attempt detected in target file path (..)"
            
        forbidden = [".git/", "etc/", "windows/", "system32/", "dev/"]
        for f in forbidden:
            if f in normalized.lower() or normalized.lower().startswith(f):
                return False, f"Attempt to modify forbidden system or git internal path: {normalized}"
                
        return True, "Path scope is valid"

    @classmethod
    def validate_unified_diff(cls, diff: str) -> Tuple[bool, List[str]]:
        errors = []
        if not diff or not diff.strip():
            return False, ["Unified diff is empty"]

        lines = diff.strip().split("\n")
        has_orig_header = any(line.startswith("--- ") for line in lines)
        has_new_header = any(line.startswith("+++ ") for line in lines)
        has_hunk = any(line.startswith("@@ ") for line in lines)

        if not has_orig_header:
            errors.append("Missing original file header (--- a/...)")
        if not has_new_header:
            errors.append("Missing new file header (+++ b/...)")
        if not has_hunk:
            errors.append("Missing diff hunk header (@@ -... +... @@)")

        in_hunk = False
        for i, line in enumerate(lines):
            if line.startswith("@@ "):
                in_hunk = True
                continue
            if in_hunk:
                if not (line.startswith(" ") or line.startswith("+") or line.startswith("-") or line == ""):
                    errors.append(f"Line {i+1} has invalid diff prefix: {line[:20]}")

        return len(errors) == 0, errors

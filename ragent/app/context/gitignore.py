import os
from pathlib import Path
from typing import List, Tuple
from wcmatch import glob

DEFAULT_IGNORE_DIRS = {
    ".git", "node_modules", ".venv", "venv", "__pycache__", "target", "dist",
    "build", ".next", "coverage", ".idea", ".vscode", ".pytest_cache", ".gradle",
    "bin", "obj", ".turbo", ".nuxt", "out"
}

class GitIgnoreFilter:

    def __init__(self, workspace_root: Path):
        self.workspace_root = workspace_root
        self.rules: List[Tuple[str, bool, bool]] = []  # (pattern, is_negation, dir_only)
        self._load_gitignore()

    def _load_gitignore(self):
        gitignore_path = self.workspace_root / ".gitignore"
        if not gitignore_path.exists() or not gitignore_path.is_file():
            return

        try:
            with open(gitignore_path, "r", encoding="utf-8", errors="replace") as f:
                for line in f:
                    line = line.strip()
                    if not line or line.startswith("#"):
                        continue

                    is_negation = False
                    if line.startswith("!"):
                        is_negation = True
                        line = line[1:].strip()

                    dir_only = False
                    if line.endswith("/"):
                        dir_only = True
                        line = line[:-1]

                    if line.startswith("/"):
                        line = line[1:]
                    elif not line.startswith("**/") and not "/" in line:
                        # Pattern without slash matches in any directory
                        line = "**/" + line

                    self.rules.append((line, is_negation, dir_only))
        except Exception:
            pass

    def is_ignored(self, relative_path: str, is_dir: bool = False) -> bool:
        norm_path = relative_path.replace("\\", "/").strip("/")
        parts = norm_path.split("/")

        # Check default ignore directories first
        for part in parts:
            if part in DEFAULT_IGNORE_DIRS:
                return True

        if not self.rules:
            return False

        ignored = False
        for pattern, is_negation, dir_only in self.rules:
            if dir_only and not is_dir:
                continue

            match = glob.globmatch(
                norm_path,
                pattern,
                flags=glob.GLOBSTAR | glob.DOTGLOB | glob.IGNORECASE
            )
            if match:
                ignored = not is_negation

        return ignored

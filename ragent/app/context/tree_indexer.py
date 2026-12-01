import os
import hashlib
from pathlib import Path
from typing import List, Dict, Set, Tuple, Optional, Any
from ..config import settings
from .models import FileCategory, FileNode
from .security import WorkspaceSecurity
from .gitignore import GitIgnoreFilter

LANGUAGE_BY_EXTENSION = {
    ".java": "Java",
    ".py": "Python",
    ".pyw": "Python",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".go": "Go",
    ".rs": "Rust",
    ".cs": "C#",
    ".php": "PHP",
    ".rb": "Ruby",
    ".sql": "SQL",
    ".sh": "Shell",
    ".bash": "Shell",
    ".ps1": "PowerShell",
    ".kt": "Kotlin",
    ".kts": "Kotlin",
    ".scala": "Scala",
    ".c": "C",
    ".cpp": "C++",
    ".h": "C/C++ Header",
    ".hpp": "C++ Header",
    ".html": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".json": "JSON",
    ".xml": "XML",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".toml": "TOML",
    ".properties": "Properties",
    ".md": "Markdown",
    ".txt": "Text"
}

MANIFEST_FILENAMES = {
    "pom.xml", "build.gradle", "build.gradle.kts", "settings.gradle",
    "package.json", "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
    "requirements.txt", "pyproject.toml", "setup.py", "setup.cfg", "Pipfile", "Pipfile.lock",
    "go.mod", "go.sum",
    "Cargo.toml", "Cargo.lock",
    "composer.json", "composer.lock",
    "Gemfile", "Gemfile.lock"
}

CONFIG_EXTENSIONS = {".yml", ".yaml", ".properties", ".toml", ".ini", ".conf", ".cfg"}

DOC_EXTENSIONS = {".md", ".rst", ".adoc", ".txt", ".pdf"}

class TreeIndexer:

    def __init__(
        self,
        workspace_root: Path,
        max_files: Optional[int] = None,
        max_depth: Optional[int] = None,
        max_file_size_bytes: Optional[int] = None,
        max_total_bytes: Optional[int] = None
    ):
        self.workspace_root = workspace_root.resolve()
        self.max_files = max_files or settings.context_max_files
        self.max_depth = max_depth or settings.context_max_depth
        self.max_file_size = max_file_size_bytes or settings.context_max_file_size_bytes
        self.max_total_bytes = max_total_bytes or settings.context_max_total_bytes
        self.gitignore_filter = GitIgnoreFilter(self.workspace_root)

    def index(self) -> Tuple[List[FileNode], Dict[str, Any]]:
        nodes: List[FileNode] = []
        directories: Set[str] = set()
        manifest_files: List[str] = []
        test_directories: Set[str] = set()

        total_bytes = 0
        limit_reached = False

        for root, dirs, files in os.walk(self.workspace_root, topdown=True, followlinks=False):
            rel_root = os.path.relpath(root, self.workspace_root).replace("\\", "/")
            if rel_root == ".":
                rel_root = ""

            # Check directory depth
            depth = len(rel_root.split("/")) if rel_root else 0
            if depth > self.max_depth:
                dirs[:] = []  # Do not recurse deeper
                continue

            # Filter dirs in-place based on gitignore and default ignore dirs
            safe_dirs = []
            for d in dirs:
                dir_rel = f"{rel_root}/{d}".strip("/")
                dir_path = Path(root) / d

                # Check symlink safety
                if dir_path.is_symlink() and not WorkspaceSecurity.is_symlink_safe(self.workspace_root, dir_path):
                    continue

                if not self.gitignore_filter.is_ignored(dir_rel, is_dir=True):
                    safe_dirs.append(d)
                    directories.add(dir_rel)
                    if "test" in d.lower():
                        test_directories.add(dir_rel)

            dirs[:] = safe_dirs

            for f in files:
                if len(nodes) >= self.max_files or total_bytes >= self.max_total_bytes:
                    limit_reached = True
                    break

                rel_path = f"{rel_root}/{f}".strip("/")
                file_path = Path(root) / f

                # Symlink escape check
                if file_path.is_symlink() and not WorkspaceSecurity.is_symlink_safe(self.workspace_root, file_path):
                    continue

                # Gitignore check
                if self.gitignore_filter.is_ignored(rel_path, is_dir=False):
                    continue

                # Secret file check
                is_secret = WorkspaceSecurity.is_secret_file(f, rel_path)
                if is_secret:
                    # Record secret file node as secret category, do not index content
                    nodes.append(FileNode(
                        relative_path=rel_path,
                        file_name=f,
                        extension=Path(f).suffix.lower(),
                        size_bytes=0,
                        category=FileCategory.SECRET,
                        is_secret=True
                    ))
                    continue

                try:
                    file_stat = file_path.stat()
                    file_size = file_stat.st_size
                except Exception:
                    continue

                ext = Path(f).suffix.lower()
                is_binary = WorkspaceSecurity.is_binary_file(file_path)

                category = self._classify_category(f, rel_path, ext, is_binary)
                language = LANGUAGE_BY_EXTENSION.get(ext)

                if f in MANIFEST_FILENAMES or rel_path in MANIFEST_FILENAMES:
                    manifest_files.append(rel_path)

                # Compute SHA-256 and count lines for text files
                content_hash = None
                line_count = None
                if not is_binary and file_size <= self.max_file_size:
                    try:
                        with open(file_path, "rb") as fp:
                            raw = fp.read()
                        content_hash = hashlib.sha256(raw).hexdigest()
                        try:
                            line_count = len(raw.decode("utf-8", errors="replace").splitlines())
                        except Exception:
                            line_count = None
                    except Exception:
                        pass

                total_bytes += file_size

                nodes.append(FileNode(
                    relative_path=rel_path,
                    file_name=f,
                    extension=ext,
                    size_bytes=file_size,
                    category=category,
                    language=language,
                    content_hash=content_hash,
                    is_binary=is_binary,
                    is_secret=False,
                    line_count=line_count
                ))

            if limit_reached:
                break

        stats = {
            "total_files": len(nodes),
            "total_size_bytes": total_bytes,
            "directories_count": len(directories),
            "manifest_files": sorted(manifest_files),
            "test_directories": sorted(list(test_directories)),
            "limit_reached": limit_reached
        }

        return nodes, stats

    def _classify_category(self, file_name: str, rel_path: str, ext: str, is_binary: bool) -> FileCategory:
        fn_lower = file_name.lower()
        rel_lower = rel_path.lower()

        if file_name in MANIFEST_FILENAMES:
            return FileCategory.DEPENDENCY_METADATA

        # Test detection: in test dir or filename contains test/spec
        if "test" in rel_lower or "tests" in rel_lower or "__tests__" in rel_lower:
            if ext in LANGUAGE_BY_EXTENSION and not is_binary:
                return FileCategory.TEST
        if fn_lower.startswith("test_") or fn_lower.endswith("_test" + ext) or fn_lower.endswith("test" + ext):
            return FileCategory.TEST
        if fn_lower.endswith(".spec" + ext) or fn_lower.endswith(".test" + ext):
            return FileCategory.TEST

        # Generated files
        if fn_lower.endswith(".min.js") or fn_lower.endswith(".min.css") or ext == ".map":
            return FileCategory.GENERATED

        # Configuration files
        if ext in CONFIG_EXTENSIONS or fn_lower in {"application.properties", "application.yml", "tsconfig.json", "vite.config.ts", "vite.config.js"}:
            return FileCategory.CONFIGURATION

        # Documentation
        if ext in DOC_EXTENSIONS or fn_lower in {"readme", "license", "notice", "contributing"}:
            return FileCategory.DOCUMENTATION

        # Source code
        if ext in LANGUAGE_BY_EXTENSION and not is_binary:
            return FileCategory.SOURCE

        return FileCategory.UNKNOWN

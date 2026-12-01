import os
from pathlib import Path
from typing import Optional, List
from ..config import settings
from ..security.sanitizer import SecuritySanitizer

SECRET_FILE_PATTERNS = [
    ".env", ".env.local", ".env.production", ".env.development",
    ".env.staging", ".env.test", "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519"
]

SECRET_EXTENSIONS = {".pem", ".key", ".pkcs12", ".pfx", ".p12", ".crt", ".der", ".keystore", ".jks"}

BINARY_EXTENSIONS = {
    ".exe", ".dll", ".so", ".dylib", ".bin", ".dat", ".db", ".sqlite", ".sqlite3",
    ".class", ".pyc", ".pyo", ".pyd", ".o", ".obj", ".a", ".lib",
    ".jar", ".war", ".ear", ".zip", ".tar", ".gz", ".7z", ".bz2", ".xz",
    ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".bmp", ".webp", ".tiff",
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".woff", ".woff2", ".ttf", ".eot", ".mp3", ".mp4", ".avi", ".mov", ".flv"
}

class SecurityError(Exception):
    """Raised when a path traversal, symlink escape, or unauthorized access is detected."""
    pass

class WorkspaceSecurity:

    @classmethod
    def validate_workspace_root(cls, workspace_path: str) -> Path:
        if not workspace_path or not str(workspace_path).strip():
            raise SecurityError("Workspace path cannot be empty.")

        path_str = str(workspace_path).replace("\\", "/")
        path = Path(workspace_path).resolve()
        if not path.exists():
            # Translate docker/linux container paths to host paths on Windows
            for prefix in ["/app/workspace/sources/", "/workspace/sources/", "/app/workspace/", "/workspace/", "sources/"]:
                if prefix in path_str:
                    scan_id = path_str.split(prefix)[-1].strip("/")
                    candidate = Path("C:/Project/JQube-workspaces/sources") / scan_id
                    if candidate.exists() and candidate.is_dir():
                        path = candidate.resolve()
                        break
            if not path.exists():
                candidate = Path("C:/Project/JQube-workspaces/sources") / Path(workspace_path).name
                if candidate.exists() and candidate.is_dir():
                    path = candidate.resolve()

            # Fallback: if workspace is not found, use default sources base directory
            if not path.exists():
                base_sources = Path("C:/Project/JQube-workspaces/sources")
                if base_sources.exists() and base_sources.is_dir():
                    # Check for latest active scan/source directory
                    subdirs = [d for d in base_sources.iterdir() if d.is_dir()]
                    if subdirs:
                        subdirs.sort(key=lambda x: x.stat().st_mtime, reverse=True)
                        path = subdirs[0].resolve()
                    else:
                        path = base_sources.resolve()

        if not path.exists():
            raise FileNotFoundError(f"Workspace path does not exist: {workspace_path}")
        if not path.is_dir():
            raise NotADirectoryError(f"Workspace path is not a directory: {workspace_path}")

        # Check against allowed roots
        canonical_str = str(path).replace("\\", "/").lower().rstrip("/")
        is_allowed = False

        for root in settings.allowed_workspace_roots:
            if not root:
                continue
            canonical_root = str(Path(root).resolve()).replace("\\", "/").lower().rstrip("/")
            if canonical_str == canonical_root or canonical_str.startswith(canonical_root + "/"):
                is_allowed = True
                break

        if not is_allowed:
            raise SecurityError(
                f"Workspace path '{workspace_path}' is outside authorized workspace boundaries."
            )

        return path

    @classmethod
    def validate_relative_path(cls, workspace_root: Path, relative_path: str) -> Path:
        if not relative_path:
            raise SecurityError("Relative path cannot be empty.")

        normalized = relative_path.replace("\\", "/").strip()
        if ".." in normalized.split("/"):
            raise SecurityError(f"Path traversal detected in relative path: {relative_path}")

        raw_target = workspace_root / normalized
        is_link = raw_target.is_symlink()
        target_path = raw_target.resolve()

        try:
            target_path.relative_to(workspace_root)
        except ValueError:
            if is_link:
                raise SecurityError(
                    f"Symlink '{relative_path}' resolves outside workspace boundary: {target_path}"
                )
            raise SecurityError(f"Path '{relative_path}' escapes workspace root '{workspace_root}'.")

        # Symlink escape check for symlinks within path hierarchy
        if is_link:
            resolved_symlink = target_path
            try:
                resolved_symlink.relative_to(workspace_root)
            except ValueError:
                raise SecurityError(
                    f"Symlink '{relative_path}' resolves outside workspace boundary: {resolved_symlink}"
                )

        return target_path

    @classmethod
    def is_symlink_safe(cls, workspace_root: Path, path: Path) -> bool:
        if not path.is_symlink():
            return True
        try:
            resolved = path.resolve()
            resolved.relative_to(workspace_root)
            return True
        except (ValueError, RuntimeError):
            return False

    @classmethod
    def is_secret_file(cls, file_name: str, relative_path: str = "") -> bool:
        name_lower = file_name.lower()
        if name_lower.endswith(".example") or name_lower.endswith(".template") or name_lower.endswith(".dist"):
            return False

        for pattern in SECRET_FILE_PATTERNS:
            if name_lower == pattern or name_lower.startswith(pattern + "."):
                return True

        ext = Path(file_name).suffix.lower()
        if ext in SECRET_EXTENSIONS:
            return True

        if "credentials" in name_lower or "service-account" in name_lower or "service_account" in name_lower:
            if ext in {".json", ".xml", ".yml", ".yaml", ".txt"}:
                return True

        if name_lower.endswith("_rsa") or name_lower.endswith("_ed25519") or name_lower.endswith("_dsa"):
            return True

        return False

    @classmethod
    def is_binary_file(cls, path: Path) -> bool:
        if path.suffix.lower() in BINARY_EXTENSIONS:
            return True
        try:
            with open(path, "rb") as f:
                chunk = f.read(8192)
                return b"\x00" in chunk
        except Exception:
            return True

    @classmethod
    def safe_read_text(
        cls,
        path: Path,
        max_bytes: int = 512000,
        redact_secrets: bool = True
    ) -> Optional[str]:
        if not path.is_file():
            return None

        file_size = path.stat().st_size
        if file_size > max_bytes:
            # Read only up to max_bytes
            pass

        try:
            with open(path, "rb") as f:
                raw_bytes = f.read(max_bytes)

            if b"\x00" in raw_bytes[:1024]:
                return None  # Binary content

            try:
                content = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                content = raw_bytes.decode("latin-1", errors="replace")

            if redact_secrets:
                content = SecuritySanitizer.redact_secrets(content)

            return content
        except Exception:
            return None

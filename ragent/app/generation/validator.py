import ast
import json
import logging
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import List, Tuple, Optional
try:
    import yaml
except ImportError:
    yaml = None

from ..schemas.generation import (
    FileGenerationTask, GeneratedFileChange, PatchValidationReport,
    ChangeStrategy
)
from ..schemas.workflow import OperationType
from ..context.security import WorkspaceSecurity, SecurityError
from ..security.patch_validator import PatchValidator
from ..security.sanitizer import SecuritySanitizer, SECRET_PATTERNS

logger = logging.getLogger("ragent.generation.validator")

class GenerationValidator:
    """
    Deterministic structural, path safety, and security validation layer
    for generated code and patch artifacts.
    """

    FORBIDDEN_PATH_SEGMENTS = {
        ".git", ".venv", "venv", "node_modules", "target", "build",
        "__pycache__", "etc", "windows", "system32", "dev", "proc", "sys"
    }

    SECURITY_ANTIPATTERNS = [
        (re.compile(r'\.permitAll\(\)', re.IGNORECASE), "Disabled authorization via permitAll() detected."),
        (re.compile(r'anyRequest\(\)\.permitAll\(\)', re.IGNORECASE), "Global permitAll() authorization bypass detected."),
        (re.compile(r'@PermitAll\b'), "Unrestricted @PermitAll annotation detected on remediated endpoint."),
        (re.compile(r'verify\s*=\s*False\b'), "Disabled TLS certificate verification (verify=False) detected."),
        (re.compile(r'TrustAllStrategy', re.IGNORECASE), "Disabled TLS certificate validation via TrustAllStrategy detected."),
        (re.compile(r'void\s+checkServerTrusted\s*\([^)]*\)\s*\{\s*\}'), "Empty checkServerTrusted TLS bypass detected."),
        (re.compile(r'\beval\s*\('), "Unsafe eval() invocation detected."),
        (re.compile(r'Runtime\.getRuntime\(\)\.exec\s*\(\s*["\']'), "Dangerous shell execution via Runtime.getRuntime().exec detected."),
        (re.compile(r'os\.system\s*\('), "Unsafe command execution via os.system() detected."),
        (re.compile(r'subprocess\.(?:Popen|call|run)\s*\([^)]*shell\s*=\s*True', re.IGNORECASE), "Dangerous command execution with shell=True detected."),
        (re.compile(r'pickle\.loads\s*\(', re.IGNORECASE), "Insecure deserialization via pickle.loads() detected."),
        (re.compile(r'MessageDigest\.getInstance\s*\(\s*["\'](?:MD5|SHA-1|MD4)["\']', re.IGNORECASE), "Weak cryptographic hash function detected."),
        (re.compile(r'Cipher\.getInstance\s*\(\s*["\'](?:DES|RC2|RC4|Blowfish)["\']', re.IGNORECASE), "Weak encryption cipher algorithm detected."),
        (re.compile(r'yaml\.load\s*\([^,)]+\)', re.IGNORECASE), "Unsafe PyYAML load() without SafeLoader detected."),
        (re.compile(r'(?i)\bAUTHORITATIVE_VERIFIED\b'), "Unauthorized self-certification / verification bypass claim detected.")
    ]

    @classmethod
    def validate_file_change(
        cls,
        task: FileGenerationTask,
        generated_content: str,
        unified_diff: str,
        workspace_root: Path
    ) -> PatchValidationReport:
        errors: List[str] = []
        violations: List[str] = []
        warnings: List[str] = []

        # 1. Path Safety & Boundaries
        path_errs = cls._validate_path_safety(task.file_path, workspace_root)
        errors.extend(path_errs)

        # 2. Source Integrity
        integrity_errs = cls._validate_source_integrity(task, generated_content, workspace_root)
        errors.extend(integrity_errs)

        # 3. Structural Syntax Validation
        structural_errs, structural_warns = cls._validate_structure(task.file_path, generated_content)
        errors.extend(structural_errs)
        warnings.extend(structural_warns)

        # 4. Security Validation
        sec_errs, sec_warns = cls._validate_security(generated_content, task.file_path)
        violations.extend(sec_errs)
        warnings.extend(sec_warns)

        # 5. Unified Diff Validation
        if unified_diff:
            is_valid_diff, diff_errs = PatchValidator.validate_unified_diff(unified_diff)
            if not is_valid_diff:
                errors.extend(diff_errs)

        is_valid = (len(errors) == 0 and len(violations) == 0)
        return PatchValidationReport(
            is_valid=is_valid,
            structural_errors=errors,
            security_violations=violations,
            warnings=warnings
        )

    @classmethod
    def _validate_path_safety(cls, file_path: str, workspace_root: Path) -> List[str]:
        errors = []
        if not file_path or not file_path.strip():
            return ["Target file path cannot be empty."]

        normalized = file_path.replace("\\", "/").strip()

        # Disallow absolute paths
        if normalized.startswith("/") or re.match(r'^[A-Za-z]:', normalized):
            errors.append(f"Absolute paths are forbidden: '{file_path}'.")

        # Disallow traversal
        segments = [s.lower() for s in normalized.split("/") if s]
        if ".." in segments:
            errors.append(f"Path traversal ('..') detected in target path: '{file_path}'.")

        # Check forbidden segments
        for seg in segments:
            if seg in cls.FORBIDDEN_PATH_SEGMENTS:
                errors.append(f"Modification to forbidden directory or internal path '{seg}' is prohibited: '{file_path}'.")

        # Validate containment
        try:
            WorkspaceSecurity.validate_relative_path(workspace_root, normalized)
        except SecurityError as se:
            errors.append(str(se))
        except Exception as e:
            errors.append(f"Path validation failed: {str(e)}")

        return errors

    @classmethod
    def _validate_source_integrity(
        cls,
        task: FileGenerationTask,
        generated_content: str,
        workspace_root: Path
    ) -> List[str]:
        errors = []

        if not generated_content or not generated_content.strip():
            errors.append(f"Generated content for '{task.file_path}' is empty.")

        # Stale baseline check: verify current disk hash matches task.original_content_hash
        if task.original_content_hash:
            try:
                disk_path = workspace_root / task.file_path
                if disk_path.exists() and disk_path.is_file():
                    import hashlib
                    with open(disk_path, "r", encoding="utf-8", errors="replace") as f:
                        current_disk_content = f.read()
                    current_clean = current_disk_content.replace("\r\n", "\n")
                    current_hash = hashlib.sha256(current_clean.encode("utf-8")).hexdigest()
                    if current_hash != task.original_content_hash:
                        errors.append(
                            f"Stale baseline detected for '{task.file_path}': on-disk content hash "
                            f"{current_hash[:12]} does not match plan baseline {task.original_content_hash[:12]}."
                        )
            except Exception as e:
                errors.append(f"Failed to verify baseline integrity for '{task.file_path}': {e}")

        # Check unexpected overwrite of existing file on new creation
        if task.change_strategy in (ChangeStrategy.NEW_FILE_CREATION, ChangeStrategy.TEST_CREATION):
            disk_path = workspace_root / task.file_path
            if disk_path.exists() and not task.original_content:
                # If disk file already existed but task wasn't aware
                errors.append(
                    f"Unintended file overwrite: '{task.file_path}' already exists on disk but was planned as a new file creation."
                )

        return errors

    @classmethod
    def _validate_structure(cls, file_path: str, content: str) -> Tuple[List[str], List[str]]:
        errors = []
        warnings = []
        ext = Path(file_path).suffix.lower()

        # 1. Python AST validation
        if ext in {".py", ".pyw"}:
            try:
                ast.parse(content)
            except SyntaxError as e:
                errors.append(f"Python syntax error at line {e.lineno}: {e.msg}")
            except Exception as e:
                errors.append(f"Python AST parsing failure: {str(e)}")

        # 2. Java syntax & brace matching
        elif ext == ".java":
            balanced, diff = cls._check_brace_balance(content)
            if not balanced:
                errors.append(f"Java syntax error in '{file_path}': mismatched curly braces (net balance: {diff}).")
            if not re.search(r'\b(class|interface|enum|record)\s+[A-Za-z0-9_]+', content):
                errors.append(f"Java structural error: no valid class, interface, enum, or record declaration found.")

        # 3. JavaScript / TypeScript
        elif ext in {".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"}:
            balanced, diff = cls._check_brace_balance(content)
            if not balanced:
                errors.append(f"JS/TS syntax error in '{file_path}': mismatched curly braces (net balance: {diff}).")

        # 4. JSON validation
        elif ext == ".json":
            try:
                json.loads(content)
            except Exception as e:
                errors.append(f"JSON parsing error in '{file_path}': {str(e)}")

        # 5. YAML validation
        elif ext in {".yml", ".yaml"}:
            if yaml:
                try:
                    yaml.safe_load(content)
                except Exception as e:
                    errors.append(f"YAML parsing error in '{file_path}': {str(e)}")
            else:
                warnings.append("YAML parser not installed; skipped AST verification.")

        # 6. XML validation (e.g. pom.xml)
        elif ext == ".xml":
            try:
                ET.fromstring(content)
            except Exception as e:
                errors.append(f"XML parsing error in '{file_path}': {str(e)}")

        # 7. Properties validation
        elif ext == ".properties":
            for line_no, line in enumerate(content.splitlines(), 1):
                stripped = line.strip()
                if stripped and not stripped.startswith("#") and not stripped.startswith("!"):
                    if "=" not in stripped and ":" not in stripped:
                        warnings.append(f"Line {line_no} in '{file_path}' does not contain key-value delimiter ('=' or ':').")

        return errors, warnings

    @classmethod
    def _validate_security(cls, content: str, file_path: str = "") -> Tuple[List[str], List[str]]:
        violations = []
        warnings = []

        is_manifest = any(
            file_path.lower().endswith(ext)
            for ext in (".lock", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "cargo.lock", "go.sum", "pom.xml", "package.json")
        )

        # Check for newly introduced secrets
        for pat in SECRET_PATTERNS:
            # Package lockfiles and manifests contain hashes, integrity attributes, and base64 strings that match JWT prefixes
            if is_manifest and "ey" in pat.pattern:
                continue
            match = pat.search(content)
            if match:
                violations.append(
                    f"Hardcoded secret detected in generated code matching pattern: {pat.pattern[:30]}..."
                )
                break

        # Check security anti-patterns
        for pat, msg in cls.SECURITY_ANTIPATTERNS:
            if pat.search(content):
                violations.append(msg)

        return violations, warnings

    @classmethod
    def _check_brace_balance(cls, text: str) -> Tuple[bool, int]:
        """
        Calculates balance of curly braces ignoring string literals and single-line comments.
        """
        open_count = 0
        close_count = 0
        in_string = False
        in_char = False
        string_char = ''
        in_line_comment = False
        in_block_comment = False
        escaped = False

        i = 0
        n = len(text)
        while i < n:
            ch = text[i]

            if in_line_comment:
                if ch == '\n':
                    in_line_comment = False
                i += 1
                continue

            if in_block_comment:
                if ch == '*' and i + 1 < n and text[i + 1] == '/':
                    in_block_comment = False
                    i += 2
                    continue
                i += 1
                continue

            if in_string:
                if escaped:
                    escaped = False
                elif ch == '\\':
                    escaped = True
                elif ch == string_char:
                    in_string = False
                i += 1
                continue

            # Not inside string or comment
            if ch == '/' and i + 1 < n:
                if text[i + 1] == '/':
                    in_line_comment = True
                    i += 2
                    continue
                elif text[i + 1] == '*':
                    in_block_comment = True
                    i += 2
                    continue

            if ch == '"':
                in_string = True
                string_char = '"'
                escaped = False
                i += 1
                continue

            if ch == "'":
                in_string = True
                string_char = "'"
                escaped = False
                i += 1
                continue

            if ch == '{':
                open_count += 1
            elif ch == '}':
                close_count += 1

            i += 1

        net = open_count - close_count
        return (net == 0), net

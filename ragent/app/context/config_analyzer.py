import re
import yaml
import json
from pathlib import Path
from typing import List, Dict, Set, Optional, Tuple
from ..security.sanitizer import SecuritySanitizer
from .models import ConfigurationItem

SENSITIVE_KEY_PATTERNS = [
    re.compile(r"(?i)(password|passwd|secret|token|api[_-]?key|credential|private[_-]?key|auth|bearer)")
]

SECURITY_CONFIG_NAMES = {
    "security", "auth", "jwt", "cors", "csrf", "oauth", "ssl", "tls", "websecurity"
}

class ConfigurationAnalyzer:

    @classmethod
    def analyze_config_file(cls, path: Path, rel_path: str) -> Optional[ConfigurationItem]:
        if not path.is_file():
            return None

        file_name = path.name.lower()
        ext = path.suffix.lower()

        # Reject secret files like .env directly
        if file_name.startswith(".env") and not file_name.endswith(".example"):
            return None

        # Determine format
        if ext in {".yml", ".yaml"}:
            fmt = "yaml"
            keys, env_refs = cls._parse_yaml(path)
        elif ext == ".properties":
            fmt = "properties"
            keys, env_refs = cls._parse_properties(path)
        elif ext == ".json":
            fmt = "json"
            keys, env_refs = cls._parse_json(path)
        elif file_name == ".env.example":
            fmt = "env_template"
            keys, env_refs = cls._parse_env_example(path)
        else:
            return None

        is_sec = any(sec in file_name or sec in rel_path.lower() for sec in SECURITY_CONFIG_NAMES)

        return ConfigurationItem(
            file_path=rel_path,
            format=fmt,
            is_security_related=is_sec,
            declared_keys=keys,
            env_var_references=env_refs
        )

    @classmethod
    def _parse_yaml(cls, path: Path) -> Tuple[List[str], List[str]]:
        keys: List[str] = []
        env_refs: Set[str] = set()

        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            # Find environment variable references: ${ENV_VAR} or ${ENV_VAR:default}
            for m in re.finditer(r"\$\{([A-Z0-9_]+)(?::[^}]*)?\}", content):
                env_refs.add(m.group(1))

            data = yaml.safe_load(content)
            if isinstance(data, dict):
                cls._extract_dict_keys("", data, keys)
        except Exception:
            pass

        return sorted(keys[:100]), sorted(list(env_refs))

    @classmethod
    def _parse_properties(cls, path: Path) -> Tuple[List[str], List[str]]:
        keys: List[str] = []
        env_refs: Set[str] = set()

        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                for line in f:
                    line = line.strip()
                    if not line or line.startswith("#") or line.startswith("!"):
                        continue
                    if "=" in line or ":" in line:
                        delim = "=" if "=" in line else ":"
                        parts = line.split(delim, 1)
                        k = parts[0].strip()
                        v = parts[1].strip() if len(parts) > 1 else ""
                        keys.append(k)

                        for m in re.finditer(r"\$\{([A-Z0-9_]+)(?::[^}]*)?\}", v):
                            env_refs.add(m.group(1))
        except Exception:
            pass

        return sorted(keys[:100]), sorted(list(env_refs))

    @classmethod
    def _parse_json(cls, path: Path) -> Tuple[List[str], List[str]]:
        keys: List[str] = []
        env_refs: Set[str] = set()

        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
            for m in re.finditer(r"\$\{([A-Z0-9_]+)(?::[^}]*)?\}", content):
                env_refs.add(m.group(1))
            data = json.loads(content)
            if isinstance(data, dict):
                cls._extract_dict_keys("", data, keys)
        except Exception:
            pass

        return sorted(keys[:100]), sorted(list(env_refs))

    @classmethod
    def _parse_env_example(cls, path: Path) -> Tuple[List[str], List[str]]:
        keys: List[str] = []
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                for line in f:
                    line = line.strip()
                    if not line or line.startswith("#"):
                        continue
                    if "=" in line:
                        k = line.split("=", 1)[0].strip()
                        keys.append(k)
        except Exception:
            pass
        return sorted(keys), sorted(keys)

    @classmethod
    def _extract_dict_keys(cls, prefix: str, d: dict, key_list: List[str], max_depth: int = 5):
        if max_depth <= 0 or len(key_list) >= 100:
            return
        for k, v in d.items():
            full_key = f"{prefix}.{k}" if prefix else str(k)
            key_list.append(full_key)
            if isinstance(v, dict):
                cls._extract_dict_keys(full_key, v, key_list, max_depth - 1)

    @classmethod
    def extract_env_var_references_from_source(cls, source_code: str) -> List[str]:
        env_vars: Set[str] = set()

        # Java: System.getenv("VAR") or System.getenv('VAR') or @Value("${VAR:default}")
        for m in re.finditer(r'System\.getenv\(\s*["\']([A-Za-z0-9_]+)["\']\s*\)', source_code):
            env_vars.add(m.group(1))
        for m in re.finditer(r'@Value\(\s*["\']\$\{([A-Za-z0-9_]+)(?::[^}]*)?\}["\']\s*\)', source_code):
            env_vars.add(m.group(1))

        # Python: os.getenv("VAR"), os.environ["VAR"], os.environ.get("VAR")
        for m in re.finditer(r'os\.(?:getenv|environ(?:\[|\.get\())\s*["\']([A-Za-z0-9_]+)["\']', source_code):
            env_vars.add(m.group(1))

        # JS / TS: process.env.VAR, import.meta.env.VITE_VAR
        for m in re.finditer(r'process\.env\.([A-Za-z0-9_]+)', source_code):
            env_vars.add(m.group(1))
        for m in re.finditer(r'import\.meta\.env\.([A-Za-z0-9_]+)', source_code):
            env_vars.add(m.group(1))

        return sorted(list(env_vars))

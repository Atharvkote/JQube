import re
import json
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import List, Dict, Any, Optional
from .models import DependencyItem

class ManifestAnalyzer:

    @classmethod
    def analyze_manifest(cls, manifest_path: Path, relative_path: str) -> List[DependencyItem]:
        if not manifest_path.exists() or not manifest_path.is_file():
            return []

        file_name = manifest_path.name.lower()
        try:
            if file_name == "pom.xml":
                return cls._analyze_pom_xml(manifest_path, relative_path)
            elif "gradle" in file_name:
                return cls._analyze_gradle(manifest_path, relative_path)
            elif file_name == "package.json":
                return cls._analyze_package_json(manifest_path, relative_path)
            elif file_name in {"requirements.txt", "requirements-dev.txt", "requirements-test.txt"}:
                return cls._analyze_requirements_txt(manifest_path, relative_path)
            elif file_name == "pyproject.toml":
                return cls._analyze_pyproject_toml(manifest_path, relative_path)
            elif file_name == "go.mod":
                return cls._analyze_go_mod(manifest_path, relative_path)
            elif file_name == "cargo.toml":
                return cls._analyze_cargo_toml(manifest_path, relative_path)
        except Exception:
            pass

        return []

    @classmethod
    def _analyze_pom_xml(cls, path: Path, rel_path: str) -> List[DependencyItem]:
        items: List[DependencyItem] = []
        try:
            tree = ET.parse(path)
            root = tree.getroot()

            def clean_tag(tag: str) -> str:
                return tag.split("}")[-1] if "}" in tag else tag

            # Resolve properties
            properties: Dict[str, str] = {}
            for child in root:
                if clean_tag(child.tag) == "properties":
                    for prop in child:
                        properties[clean_tag(prop.tag)] = (prop.text or "").strip()

            def resolve_value(val: Optional[str]) -> Optional[str]:
                if not val:
                    return val
                match = re.match(r"\$\{([^}]+)\}", val)
                if match and match.group(1) in properties:
                    return properties[match.group(1)]
                return val

            # Check dependencies
            for child in root.iter():
                if clean_tag(child.tag) == "dependency":
                    gid = ""
                    aid = ""
                    ver = None
                    scope = "production"

                    for d_field in child:
                        tag_name = clean_tag(d_field.tag)
                        txt = (d_field.text or "").strip()
                        if tag_name == "groupId":
                            gid = resolve_value(txt) or txt
                        elif tag_name == "artifactId":
                            aid = resolve_value(txt) or txt
                        elif tag_name == "version":
                            ver = resolve_value(txt)
                        elif tag_name == "scope":
                            scope_raw = resolve_value(txt) or "compile"
                            scope = "test" if scope_raw == "test" else ("dev" if scope_raw in {"provided", "system"} else "production")

                    if aid:
                        dep_name = f"{gid}:{aid}" if gid else aid
                        items.append(DependencyItem(
                            name=dep_name,
                            version=ver,
                            scope=scope,
                            ecosystem="Maven",
                            manifest_file=rel_path
                        ))
        except Exception:
            pass
        return items

    @classmethod
    def _analyze_gradle(cls, path: Path, rel_path: str) -> List[DependencyItem]:
        items: List[DependencyItem] = []
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            dep_pattern = re.compile(
                r'(implementation|testImplementation|compileOnly|runtimeOnly|api|annotationProcessor)\s*\(?[\'"]([^\'":]+):([^\'":]+)(?::([^\'"]+))?[\'"]\)?'
            )
            for match in dep_pattern.finditer(content):
                scope_kw, gid, aid, ver = match.groups()
                scope = "test" if "test" in scope_kw.lower() else ("dev" if "only" in scope_kw.lower() or "processor" in scope_kw.lower() else "production")
                items.append(DependencyItem(
                    name=f"{gid}:{aid}",
                    version=ver,
                    scope=scope,
                    ecosystem="Gradle",
                    manifest_file=rel_path
                ))
        except Exception:
            pass
        return items

    @classmethod
    def _analyze_package_json(cls, path: Path, rel_path: str) -> List[DependencyItem]:
        items: List[DependencyItem] = []
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                data = json.load(f)

            if isinstance(data, dict):
                for pkg, ver in data.get("dependencies", {}).items():
                    items.append(DependencyItem(
                        name=pkg,
                        version=str(ver),
                        scope="production",
                        ecosystem="npm",
                        manifest_file=rel_path
                    ))
                for pkg, ver in data.get("devDependencies", {}).items():
                    items.append(DependencyItem(
                        name=pkg,
                        version=str(ver),
                        scope="dev",
                        ecosystem="npm",
                        manifest_file=rel_path
                    ))
                for pkg, ver in data.get("peerDependencies", {}).items():
                    items.append(DependencyItem(
                        name=pkg,
                        version=str(ver),
                        scope="peer",
                        ecosystem="npm",
                        manifest_file=rel_path
                    ))
        except Exception:
            pass
        return items

    @classmethod
    def _analyze_requirements_txt(cls, path: Path, rel_path: str) -> List[DependencyItem]:
        items: List[DependencyItem] = []
        scope = "dev" if "dev" in path.name.lower() or "test" in path.name.lower() else "production"
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                for line in f:
                    line = line.strip()
                    if not line or line.startswith("#") or line.startswith("-"):
                        continue
                    # Parse name and version constraint
                    match = re.match(r"^([a-zA-Z0-9_\-\.]+)\s*([=><~^!].*)?$", line)
                    if match:
                        name = match.group(1)
                        ver = (match.group(2) or "").strip()
                        items.append(DependencyItem(
                            name=name,
                            version=ver if ver else None,
                            scope=scope,
                            ecosystem="Python",
                            manifest_file=rel_path
                        ))
        except Exception:
            pass
        return items

    @classmethod
    def _analyze_pyproject_toml(cls, path: Path, rel_path: str) -> List[DependencyItem]:
        items: List[DependencyItem] = []
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            in_dependencies = False
            for line in content.splitlines():
                line = line.strip()
                if line.startswith("[project.dependencies]") or line.startswith("[tool.poetry.dependencies]"):
                    in_dependencies = True
                    continue
                elif line.startswith("[") and in_dependencies:
                    in_dependencies = False
                    continue

                if in_dependencies and line and not line.startswith("#"):
                    if "=" in line:
                        parts = line.split("=", 1)
                        name = parts[0].strip().strip('"\'')
                        ver = parts[1].strip().strip('"\'')
                        items.append(DependencyItem(
                            name=name,
                            version=ver,
                            scope="production",
                            ecosystem="Python",
                            manifest_file=rel_path
                        ))
                    elif line.startswith('"') or line.startswith("'"):
                        clean = line.strip('"\' ,')
                        match = re.match(r"^([a-zA-Z0-9_\-\.]+)\s*([=><~^!].*)?$", clean)
                        if match:
                            items.append(DependencyItem(
                                name=match.group(1),
                                version=(match.group(2) or "").strip() or None,
                                scope="production",
                                ecosystem="Python",
                                manifest_file=rel_path
                            ))
        except Exception:
            pass
        return items

    @classmethod
    def _analyze_go_mod(cls, path: Path, rel_path: str) -> List[DependencyItem]:
        items: List[DependencyItem] = []
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            in_require = False
            for line in content.splitlines():
                line = line.strip()
                if line == "require (":
                    in_require = True
                    continue
                elif line == ")" and in_require:
                    in_require = False
                    continue

                if in_require and line and not line.startswith("//"):
                    parts = line.split()
                    if len(parts) >= 2:
                        items.append(DependencyItem(
                            name=parts[0],
                            version=parts[1],
                            scope="production",
                            ecosystem="Go",
                            manifest_file=rel_path
                        ))
                elif line.startswith("require ") and not in_require:
                    parts = line.replace("require ", "").split()
                    if len(parts) >= 2:
                        items.append(DependencyItem(
                            name=parts[0],
                            version=parts[1],
                            scope="production",
                            ecosystem="Go",
                            manifest_file=rel_path
                        ))
        except Exception:
            pass
        return items

    @classmethod
    def _analyze_cargo_toml(cls, path: Path, rel_path: str) -> List[DependencyItem]:
        items: List[DependencyItem] = []
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            current_section = None
            for line in content.splitlines():
                line = line.strip()
                if line.startswith("[") and line.endswith("]"):
                    current_section = line[1:-1].strip()
                    continue

                if current_section in {"dependencies", "dev-dependencies"} and line and not line.startswith("#"):
                    if "=" in line:
                        parts = line.split("=", 1)
                        name = parts[0].strip()
                        ver = parts[1].strip().strip('"\'')
                        scope = "dev" if current_section == "dev-dependencies" else "production"
                        items.append(DependencyItem(
                            name=name,
                            version=ver if not ver.startswith("{") else None,
                            scope=scope,
                            ecosystem="Rust",
                            manifest_file=rel_path
                        ))
        except Exception:
            pass
        return items

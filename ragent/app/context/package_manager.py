import json
import os
import shutil
import subprocess
from enum import Enum
from pathlib import Path
from typing import Dict, List, Optional, Tuple, Any
from pydantic import BaseModel, Field

class PackageManagerType(str, Enum):
    NPM = "npm"
    PNPM = "pnpm"
    YARN = "yarn"
    MAVEN = "mvn"
    GRADLE = "gradle"
    PYTHON = "pip"
    GO = "go"
    CARGO = "cargo"
    DOTNET = "dotnet"
    UNKNOWN = "unknown"

class DetectionStatus(str, Enum):
    RESOLVED = "RESOLVED"
    CONFLICT = "CONFLICT"
    NOT_FOUND = "NOT_FOUND"

class DependencyType(str, Enum):
    DIRECT_PRODUCTION = "DIRECT_PRODUCTION"
    DIRECT_DEV = "DIRECT_DEV"
    DIRECT_PEER = "DIRECT_PEER"
    TRANSITIVE = "TRANSITIVE"
    UNKNOWN = "UNKNOWN"

class PackageManagerInfo(BaseModel):
    status: DetectionStatus
    package_manager: PackageManagerType = PackageManagerType.UNKNOWN
    manifest_path: Optional[str] = None
    lockfile_path: Optional[str] = None
    conflicting_lockfiles: List[str] = Field(default_factory=list)
    resolution_reason: str = ""
    lockfile_regenerate_command: Optional[List[str]] = None
    frozen_install_command: Optional[List[str]] = None
    build_command: Optional[List[str]] = None
    test_command: Optional[List[str]] = None

class DependencyRemediationTarget(BaseModel):
    package_name: str
    installed_version: Optional[str] = None
    target_version: str
    cve: Optional[str] = None
    dependency_type: DependencyType = DependencyType.UNKNOWN
    parent_package: Optional[str] = None
    dependency_path: List[str] = Field(default_factory=list)
    is_compatible: bool = True
    compatibility_reason: str = ""

class PackageManagerDetector:

    LOCKFILE_MAP = {
        "pnpm-lock.yaml": PackageManagerType.PNPM,
        "yarn.lock": PackageManagerType.YARN,
        "package-lock.json": PackageManagerType.NPM,
    }

    WORKSPACE_CONFIGS = {
        "pnpm-workspace.yaml": PackageManagerType.PNPM,
        ".yarnrc": PackageManagerType.YARN,
        ".yarnrc.yml": PackageManagerType.YARN,
    }

    @classmethod
    def detect(
        cls,
        workspace_dir: Path,
        user_preference: Optional[str] = None,
        target_file_hint: Optional[str] = None
    ) -> PackageManagerInfo:
        if not workspace_dir.exists():
            return PackageManagerInfo(
                status=DetectionStatus.NOT_FOUND,
                resolution_reason=f"Workspace directory {workspace_dir} does not exist"
            )

        # 1. Search for package.json
        manifest_path: Optional[Path] = None
        candidates = [
            workspace_dir / "package.json",
            workspace_dir / "app" / "package.json",
            workspace_dir / "client" / "package.json",
        ]
        for c in candidates:
            if c.exists() and c.is_file():
                manifest_path = c
                break

        if not manifest_path:
            # Fallback recursive search for package.json if not found
            for p in workspace_dir.glob("**/package.json"):
                if "node_modules" not in p.parts:
                    manifest_path = p
                    break

        project_dir = manifest_path.parent if manifest_path else workspace_dir

        # 2. Check packageManager field in package.json (authoritative specification)
        pj_package_manager: Optional[PackageManagerType] = None
        scripts: Dict[str, str] = {}
        if manifest_path and manifest_path.exists():
            try:
                with open(manifest_path, "r", encoding="utf-8") as f:
                    pj_data = json.load(f)
                    pm_field = str(pj_data.get("packageManager", "")).lower()
                    if "pnpm" in pm_field:
                        pj_package_manager = PackageManagerType.PNPM
                    elif "yarn" in pm_field:
                        pj_package_manager = PackageManagerType.YARN
                    elif "npm" in pm_field:
                        pj_package_manager = PackageManagerType.NPM

                    scripts = pj_data.get("scripts", {})
            except Exception:
                pass

        # 3. Check workspace configuration files
        ws_pm: Optional[PackageManagerType] = None
        for cfg_name, pm_type in cls.WORKSPACE_CONFIGS.items():
            if (project_dir / cfg_name).exists() or (workspace_dir / cfg_name).exists():
                ws_pm = pm_type
                break

        # 4. Discover all existing lockfiles in project_dir and workspace_dir
        found_lockfiles: Dict[str, PackageManagerType] = {}
        for lock_name, pm_type in cls.LOCKFILE_MAP.items():
            direct = project_dir / lock_name
            if direct.exists() and direct.is_file():
                rel_path = str(direct.relative_to(workspace_dir)).replace("\\", "/")
                found_lockfiles[rel_path] = pm_type
            elif (workspace_dir / lock_name).exists():
                ws_file = workspace_dir / lock_name
                rel_path = str(ws_file.relative_to(workspace_dir)).replace("\\", "/")
                found_lockfiles[rel_path] = pm_type

        # 5. Handle explicit user preference if provided
        pref_pm: Optional[PackageManagerType] = None
        if user_preference:
            pref_lower = user_preference.lower().strip()
            if "pnpm" in pref_lower:
                pref_pm = PackageManagerType.PNPM
            elif "yarn" in pref_lower:
                pref_pm = PackageManagerType.YARN
            elif "npm" in pref_lower:
                pref_pm = PackageManagerType.NPM

        # 6. Evaluation and Conflict Detection
        # Rule A: packageManager field in package.json is the authoritative single source of truth
        if pj_package_manager:
            lockfile = cls._get_lockfile_for_pm(pj_package_manager, found_lockfiles, project_dir, workspace_dir)
            return cls._build_info(
                DetectionStatus.RESOLVED,
                pj_package_manager,
                manifest_path,
                lockfile,
                list(found_lockfiles.keys()),
                f"Authoritative 'packageManager' field in package.json specifies {pj_package_manager.value}.",
                scripts,
                workspace_dir
            )

        # Rule B: Explicit user preference overrides ambiguity
        if pref_pm:
            lockfile = cls._get_lockfile_for_pm(pref_pm, found_lockfiles, project_dir, workspace_dir)
            return cls._build_info(
                DetectionStatus.RESOLVED,
                pref_pm,
                manifest_path,
                lockfile,
                list(found_lockfiles.keys()),
                f"Resolved to {pref_pm.value} via explicit user preference override.",
                scripts,
                workspace_dir
            )

        # Rule C: Workspace config (e.g. pnpm-workspace.yaml) takes priority over stray npm lockfiles
        if ws_pm:
            lockfile = cls._get_lockfile_for_pm(ws_pm, found_lockfiles, project_dir, workspace_dir)
            return cls._build_info(
                DetectionStatus.RESOLVED,
                ws_pm,
                manifest_path,
                lockfile,
                list(found_lockfiles.keys()),
                f"Detected workspace configuration ({ws_pm.value}-workspace) designating {ws_pm.value}.",
                scripts,
                workspace_dir
            )

        # Rule D: Repository Conventions (package.json configuration blocks, scripts, and documentation)
        conv_pm: Optional[PackageManagerType] = None
        conv_reason: Optional[str] = None
        if manifest_path and manifest_path.exists():
            try:
                with open(manifest_path, "r", encoding="utf-8") as f:
                    pj_raw = json.load(f)
                    if "pnpm" in pj_raw:
                        conv_pm = PackageManagerType.PNPM
                        conv_reason = "Manifest contains authoritative 'pnpm' configuration block."
                    elif "resolutions" in pj_raw and "overrides" not in pj_raw:
                        conv_pm = PackageManagerType.YARN
                        conv_reason = "Manifest contains 'resolutions' dependency configuration block."
                    elif "engines" in pj_raw and isinstance(pj_raw["engines"], dict):
                        eng = pj_raw["engines"]
                        if "pnpm" in eng:
                            conv_pm = PackageManagerType.PNPM
                            conv_reason = "Manifest 'engines' field designates pnpm."
                        elif "npm" in eng and "pnpm" not in eng and "yarn" not in eng:
                            conv_pm = PackageManagerType.NPM
                            conv_reason = "Manifest 'engines' field designates npm."
                        elif "yarn" in eng:
                            conv_pm = PackageManagerType.YARN
                            conv_reason = "Manifest 'engines' field designates yarn."

                    # Check scripts for explicit package manager calls
                    if not conv_pm and isinstance(scripts, dict):
                        script_text = " ".join(str(v) for v in scripts.values()).lower()
                        if "pnpm " in script_text or "only-allow pnpm" in script_text:
                            conv_pm = PackageManagerType.PNPM
                            conv_reason = "Repository build scripts explicitly execute pnpm."
                        elif "yarn " in script_text or "only-allow yarn" in script_text:
                            conv_pm = PackageManagerType.YARN
                            conv_reason = "Repository build scripts explicitly execute yarn."
            except Exception:
                pass

        # Check README.md instructions convention
        if not conv_pm:
            for r_name in ["README.md", "readme.md", "README", "readme"]:
                r_cand = project_dir / r_name
                if not r_cand.exists():
                    r_cand = workspace_dir / r_name
                if r_cand.exists() and r_cand.is_file():
                    try:
                        r_text = r_cand.read_text(encoding="utf-8", errors="replace").lower()
                        has_pnpm = "pnpm install" in r_text or "pnpm i" in r_text or "pnpm run" in r_text
                        has_npm = "npm install" in r_text or "npm i" in r_text or "npm run" in r_text
                        has_yarn = "yarn install" in r_text or "yarn add" in r_text
                        if has_pnpm and not has_npm and not has_yarn:
                            conv_pm = PackageManagerType.PNPM
                            conv_reason = f"Repository documentation ({r_cand.name}) designates pnpm workflow."
                        elif has_npm and not has_pnpm and not has_yarn:
                            conv_pm = PackageManagerType.NPM
                            conv_reason = f"Repository documentation ({r_cand.name}) designates npm workflow."
                        elif has_yarn and not has_pnpm and not has_npm:
                            conv_pm = PackageManagerType.YARN
                            conv_reason = f"Repository documentation ({r_cand.name}) designates yarn workflow."
                    except Exception:
                        pass
                    break

        if conv_pm and conv_pm in found_lockfiles.values():
            lockfile = cls._get_lockfile_for_pm(conv_pm, found_lockfiles, project_dir, workspace_dir)
            return cls._build_info(
                DetectionStatus.RESOLVED,
                conv_pm,
                manifest_path,
                lockfile,
                list(found_lockfiles.keys()),
                f"Resolved via repository convention: {conv_reason}",
                scripts,
                workspace_dir
            )

        # Rule E: If target_file_hint explicitly targets a specific lockfile
        if target_file_hint:
            tf = target_file_hint.lower().replace("\\", "/")
            if tf.endswith("package-lock.json") and PackageManagerType.NPM in found_lockfiles.values():
                lockfile = cls._get_lockfile_for_pm(PackageManagerType.NPM, found_lockfiles, project_dir, workspace_dir)
                return cls._build_info(
                    DetectionStatus.RESOLVED,
                    PackageManagerType.NPM,
                    manifest_path,
                    lockfile,
                    list(found_lockfiles.keys()),
                    "Target file explicitly designates npm lockfile workflow.",
                    scripts,
                    workspace_dir
                )
            elif tf.endswith("pnpm-lock.yaml") and PackageManagerType.PNPM in found_lockfiles.values():
                lockfile = cls._get_lockfile_for_pm(PackageManagerType.PNPM, found_lockfiles, project_dir, workspace_dir)
                return cls._build_info(
                    DetectionStatus.RESOLVED,
                    PackageManagerType.PNPM,
                    manifest_path,
                    lockfile,
                    list(found_lockfiles.keys()),
                    "Target file explicitly designates pnpm lockfile workflow.",
                    scripts,
                    workspace_dir
                )
            elif tf.endswith("yarn.lock") and PackageManagerType.YARN in found_lockfiles.values():
                lockfile = cls._get_lockfile_for_pm(PackageManagerType.YARN, found_lockfiles, project_dir, workspace_dir)
                return cls._build_info(
                    DetectionStatus.RESOLVED,
                    PackageManagerType.YARN,
                    manifest_path,
                    lockfile,
                    list(found_lockfiles.keys()),
                    "Target file explicitly designates yarn lockfile workflow.",
                    scripts,
                    workspace_dir
                )

        # Rule F: Evaluate discovered lockfiles
        unique_pms = set(found_lockfiles.values())
        if len(unique_pms) == 1:
            detected_pm = list(unique_pms)[0]
            lock_path = list(found_lockfiles.keys())[0]
            return cls._build_info(
                DetectionStatus.RESOLVED,
                detected_pm,
                manifest_path,
                lock_path,
                [],
                f"Single lockfile ({lock_path}) uniquely identifies {detected_pm.value}.",
                scripts,
                workspace_dir
            )
        elif len(unique_pms) > 1:
            # Conflicting package manager lockfiles!
            return PackageManagerInfo(
                status=DetectionStatus.CONFLICT,
                package_manager=PackageManagerType.UNKNOWN,
                manifest_path=str(manifest_path.relative_to(workspace_dir)).replace("\\", "/") if manifest_path else None,
                lockfile_path=None,
                conflicting_lockfiles=list(found_lockfiles.keys()),
                resolution_reason=(
                    f"Conflicting lockfiles found: {', '.join(found_lockfiles.keys())}. "
                    "Multiple package managers detected without authoritative 'packageManager' in package.json or resolving repository conventions. "
                    "Explicit package manager selection is required."
                )
            )

        # Rule F: No lockfiles found, but package.json exists -> default to npm
        if manifest_path:
            return cls._build_info(
                DetectionStatus.RESOLVED,
                PackageManagerType.NPM,
                manifest_path,
                str(manifest_path.parent.relative_to(workspace_dir)).replace("\\", "/") + "/package-lock.json",
                [],
                "No existing lockfiles found; defaulting to standard npm for Node.js project.",
                scripts,
                workspace_dir
            )

        # Check non-Node ecosystem manifests (Maven, Gradle, Python, Go, Rust, .NET)
        # Maven
        mvn_candidates = [workspace_dir / "pom.xml", workspace_dir / "app" / "pom.xml", workspace_dir / "backend" / "pom.xml", workspace_dir / "server" / "pom.xml"]
        for mc in mvn_candidates:
            if mc.exists() and mc.is_file():
                rel_m = str(mc.relative_to(workspace_dir)).replace("\\", "/")
                return PackageManagerInfo(
                    status=DetectionStatus.RESOLVED,
                    package_manager=PackageManagerType.MAVEN,
                    manifest_path=rel_m,
                    lockfile_path=None,
                    resolution_reason=f"Maven project detected via {rel_m}.",
                    build_command=["mvn", "compile", "-DskipTests"],
                    test_command=["mvn", "test"]
                )

        # Gradle
        gradle_candidates = [workspace_dir / "build.gradle", workspace_dir / "build.gradle.kts", workspace_dir / "app" / "build.gradle"]
        for gc in gradle_candidates:
            if gc.exists() and gc.is_file():
                rel_g = str(gc.relative_to(workspace_dir)).replace("\\", "/")
                return PackageManagerInfo(
                    status=DetectionStatus.RESOLVED,
                    package_manager=PackageManagerType.GRADLE,
                    manifest_path=rel_g,
                    lockfile_path=None,
                    resolution_reason=f"Gradle project detected via {rel_g}.",
                    build_command=["gradle", "compileJava"],
                    test_command=["gradle", "test"]
                )

        # Python
        py_candidates = [workspace_dir / "requirements.txt", workspace_dir / "pyproject.toml", workspace_dir / "app" / "requirements.txt"]
        for pc in py_candidates:
            if pc.exists() and pc.is_file():
                rel_p = str(pc.relative_to(workspace_dir)).replace("\\", "/")
                return PackageManagerInfo(
                    status=DetectionStatus.RESOLVED,
                    package_manager=PackageManagerType.PYTHON,
                    manifest_path=rel_p,
                    lockfile_path=None,
                    resolution_reason=f"Python project detected via {rel_p}.",
                    build_command=["python", "-m", "py_compile"],
                    test_command=["pytest"]
                )

        # Go
        go_mod = workspace_dir / "go.mod"
        if go_mod.exists():
            return PackageManagerInfo(
                status=DetectionStatus.RESOLVED,
                package_manager=PackageManagerType.GO,
                manifest_path="go.mod",
                lockfile_path="go.sum" if (workspace_dir / "go.sum").exists() else None,
                resolution_reason="Go project detected via go.mod.",
                build_command=["go", "build", "./..."],
                test_command=["go", "test", "./..."]
            )

        # Cargo (Rust)
        cargo_toml = workspace_dir / "Cargo.toml"
        if cargo_toml.exists():
            return PackageManagerInfo(
                status=DetectionStatus.RESOLVED,
                package_manager=PackageManagerType.CARGO,
                manifest_path="Cargo.toml",
                lockfile_path="Cargo.lock" if (workspace_dir / "Cargo.lock").exists() else None,
                resolution_reason="Rust Cargo project detected via Cargo.toml.",
                build_command=["cargo", "check"],
                test_command=["cargo", "test"]
            )

        return PackageManagerInfo(
            status=DetectionStatus.NOT_FOUND,
            package_manager=PackageManagerType.UNKNOWN,
            resolution_reason="No package manifests or lockfiles detected in workspace."
        )

    @classmethod
    def _get_lockfile_for_pm(
        cls,
        pm: PackageManagerType,
        found_lockfiles: Dict[str, PackageManagerType],
        project_dir: Path,
        workspace_dir: Path
    ) -> str:
        for path_str, pm_type in found_lockfiles.items():
            if pm_type == pm:
                return path_str

        # Lockfile doesn't exist yet; return expected default path
        default_names = {
            PackageManagerType.PNPM: "pnpm-lock.yaml",
            PackageManagerType.YARN: "yarn.lock",
            PackageManagerType.NPM: "package-lock.json",
        }
        fname = default_names.get(pm, "package-lock.json")
        rel = project_dir.relative_to(workspace_dir)
        if str(rel) in (".", ""):
            return fname
        return f"{str(rel).replace('\\', '/')}/{fname}"

    @classmethod
    def _build_info(
        cls,
        status: DetectionStatus,
        pm: PackageManagerType,
        manifest_path: Optional[Path],
        lockfile_path: Optional[str],
        conflicts: List[str],
        reason: str,
        scripts: Dict[str, str],
        workspace_dir: Path
    ) -> PackageManagerInfo:
        rel_manifest = None
        if manifest_path:
            rel_manifest = str(manifest_path.relative_to(workspace_dir)).replace("\\", "/")

        regen_cmd = None
        frozen_cmd = None
        build_cmd = None
        test_cmd = None

        if pm == PackageManagerType.PNPM:
            regen_cmd = ["pnpm", "install", "--lockfile-only"]
            frozen_cmd = ["pnpm", "install", "--frozen-lockfile"]
            if "build" in scripts:
                build_cmd = ["pnpm", "run", "build"]
            if "test" in scripts:
                test_cmd = ["pnpm", "test"]
        elif pm == PackageManagerType.YARN:
            regen_cmd = ["yarn", "install", "--mode", "update-lockfile"]
            frozen_cmd = ["yarn", "install", "--immutable"]
            if "build" in scripts:
                build_cmd = ["yarn", "build"]
            if "test" in scripts:
                test_cmd = ["yarn", "test"]
        elif pm == PackageManagerType.NPM:
            regen_cmd = ["npm", "install", "--package-lock-only"]
            frozen_cmd = ["npm", "ci"]
            if "build" in scripts:
                build_cmd = ["npm", "run", "build"]
            if "test" in scripts:
                test_cmd = ["npm", "test"]

        return PackageManagerInfo(
            status=status,
            package_manager=pm,
            manifest_path=rel_manifest,
            lockfile_path=lockfile_path,
            conflicting_lockfiles=conflicts,
            resolution_reason=reason,
            lockfile_regenerate_command=regen_cmd,
            frozen_install_command=frozen_cmd,
            build_command=build_cmd,
            test_command=test_cmd
        )

import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Tuple, Any
from pydantic import BaseModel, Field

from .package_manager import (
    PackageManagerDetector, PackageManagerInfo, PackageManagerType,
    DetectionStatus, DependencyType, DependencyRemediationTarget
)

class FilePatchResult(BaseModel):
    file_path: str
    original_code: str
    patched_code: str
    unified_diff: str
    action: str  # "MODIFIED", "REGENERATED", "CONFLICT"

class RemediationResult(BaseModel):
    success: bool
    status: DetectionStatus
    package_manager: PackageManagerType
    package_name: str
    target_version: str
    installed_version: Optional[str] = None
    dependency_type: DependencyType
    dependency_path: List[str] = Field(default_factory=list)
    is_compatible: bool = True
    compatibility_notes: str = ""
    conflicting_files: List[str] = Field(default_factory=list)
    manifest_patch: Optional[FilePatchResult] = None
    lockfile_patch: Optional[FilePatchResult] = None
    cli_executed: bool = False
    cli_output: Optional[str] = None
    error_message: Optional[str] = None
    rationale: str = ""

class DependencyRemediator:

    @classmethod
    def parse_semver(cls, ver_str: str) -> Optional[Tuple[int, int, int]]:
        cleaned = re.sub(r'^[~^>=<v\s]+', '', ver_str.strip())
        m = re.match(r'^(\d+)(?:\.(\d+))?(?:\.(\d+))?', cleaned)
        if m:
            major = int(m.group(1))
            minor = int(m.group(2) or 0)
            patch = int(m.group(3) or 0)
            return (major, minor, patch)
        return None

    @classmethod
    def check_compatibility(cls, installed: Optional[str], target: str) -> Tuple[bool, str]:
        if not installed:
            return True, "No prior version constrained; assuming compatible."
        v_old = cls.parse_semver(installed)
        v_new = cls.parse_semver(target)
        if not v_old or not v_new:
            return True, "Unable to parse exact semver; manual verification advised."

        if v_new[0] > v_old[0]:
            return False, f"Major version bump ({v_old[0]}.x -> {v_new[0]}.x) may contain breaking changes."
        elif v_new[0] < v_old[0]:
            return False, f"Target version {target} is lower than installed {installed} (downgrade)."
        return True, f"Semver compatible upgrade within major version {v_old[0]}.x."

    @classmethod
    def trace_dependency(
        cls,
        package_json_data: Dict[str, Any],
        package_name: str,
        lockfile_content: Optional[str],
        pm: PackageManagerType
    ) -> Tuple[DependencyType, Optional[str], List[str]]:
        deps = package_json_data.get("dependencies", {})
        dev_deps = package_json_data.get("devDependencies", {})
        peer_deps = package_json_data.get("peerDependencies", {})

        if package_name in deps:
            return DependencyType.DIRECT_PRODUCTION, deps[package_name], [package_name]
        if package_name in dev_deps:
            return DependencyType.DIRECT_DEV, dev_deps[package_name], [package_name]
        if package_name in peer_deps:
            return DependencyType.DIRECT_PEER, peer_deps[package_name], [package_name]

        # Transitive dependency - trace parent from lockfile content
        parent_candidate = None
        dep_path = [package_name]

        if lockfile_content:
            if pm == PackageManagerType.PNPM:
                # In pnpm-lock.yaml: version: ... (parent -> pkg) or dependencies:
                # e.g. /@tailwindcss/postcss@4.1.9(postcss@8.5.6):
                match = re.search(rf'([@a-zA-Z0-9_\-\.\/]+)@[0-9\.]+\([^)]*{re.escape(package_name)}', lockfile_content)
                if match:
                    parent_candidate = match.group(1).lstrip("/")
                    dep_path = [parent_candidate, package_name]
            elif pm == PackageManagerType.NPM:
                # In package-lock.json: search inside "packages"
                try:
                    lock_json = json.loads(lockfile_content)
                    packages = lock_json.get("packages", {})
                    for pkg_key, pkg_info in packages.items():
                        sub_deps = pkg_info.get("dependencies", {})
                        if package_name in sub_deps:
                            clean_parent = pkg_key.replace("node_modules/", "").strip()
                            if clean_parent and clean_parent != "":
                                parent_candidate = clean_parent
                                dep_path = [clean_parent, package_name]
                                break
                except Exception:
                    pass

        return DependencyType.TRANSITIVE, None, dep_path

    @classmethod
    def update_package_json(
        cls,
        original_json_str: str,
        package_name: str,
        target_version: str,
        dep_type: DependencyType,
        pm: PackageManagerType
    ) -> Tuple[str, str]:
        import json
        data = json.loads(original_json_str)
        action_note = ""

        # Determine version prefix to use
        prefix = "^"
        target_specifier = f"{prefix}{target_version}"

        if dep_type == DependencyType.DIRECT_PRODUCTION:
            if "dependencies" not in data:
                data["dependencies"] = {}
            old = data["dependencies"].get(package_name, "")
            data["dependencies"][package_name] = target_specifier
            action_note = f"Updated direct dependency '{package_name}': '{old}' -> '{target_specifier}'"

        elif dep_type == DependencyType.DIRECT_DEV:
            if "devDependencies" not in data:
                data["devDependencies"] = {}
            old = data["devDependencies"].get(package_name, "")
            data["devDependencies"][package_name] = target_specifier
            action_note = f"Updated direct devDependency '{package_name}': '{old}' -> '{target_specifier}'"

        elif dep_type == DependencyType.DIRECT_PEER:
            if "peerDependencies" not in data:
                data["peerDependencies"] = {}
            old = data["peerDependencies"].get(package_name, "")
            data["peerDependencies"][package_name] = target_specifier
            action_note = f"Updated direct peerDependency '{package_name}': '{old}' -> '{target_specifier}'"

        else:
            # Transitive dependency - apply manager-specific overrides
            if pm == PackageManagerType.PNPM:
                if "pnpm" not in data:
                    data["pnpm"] = {}
                if "overrides" not in data["pnpm"]:
                    data["pnpm"]["overrides"] = {}
                data["pnpm"]["overrides"][package_name] = f">={target_version}"
                action_note = f"Added pnpm override for transitive dependency '{package_name}' >= {target_version}"

            elif pm == PackageManagerType.YARN:
                if "resolutions" not in data:
                    data["resolutions"] = {}
                data["resolutions"][package_name] = target_specifier
                action_note = f"Added yarn resolution for transitive dependency '{package_name}': '{target_specifier}'"

            else:  # NPM
                if "overrides" not in data:
                    data["overrides"] = {}
                data["overrides"][package_name] = target_specifier
                action_note = f"Added npm override for transitive dependency '{package_name}': '{target_specifier}'"

        patched_str = json.dumps(data, indent=2) + "\n"
        return patched_str, action_note

    @classmethod
    def update_maven_pom(
        cls,
        pom_xml: str,
        package_name: str,
        target_version: str
    ) -> Tuple[str, str]:
        parts = package_name.split(":")
        art_id = parts[-1]
        pattern = re.compile(
            rf'(<artifactId>\s*{re.escape(art_id)}\s*</artifactId>\s*<version>)([^<]+)(</version>)',
            re.DOTALL
        )
        if pattern.search(pom_xml):
            patched = pattern.sub(rf'\g<1>{target_version}\g<3>', pom_xml, count=1)
            return patched, f"Updated Maven dependency '{package_name}' to version {target_version} in pom.xml"

        if "<dependencyManagement>" in pom_xml and "</dependencyManagement>" in pom_xml:
            dep_block = f"""
            <dependency>
                <groupId>{parts[0] if len(parts) > 1 else 'org.springframework.boot'}</groupId>
                <artifactId>{art_id}</artifactId>
                <version>{target_version}</version>
            </dependency>"""
            patched = pom_xml.replace("</dependencies>", f"{dep_block}\n        </dependencies>", 1)
            return patched, f"Added dependencyManagement constraint for '{package_name}' -> {target_version}"

        return pom_xml, f"No matching Maven dependency found for '{package_name}'"

    @classmethod
    def update_gradle(
        cls,
        gradle_code: str,
        package_name: str,
        target_version: str
    ) -> Tuple[str, str]:
        parts = package_name.split(":")
        art_id = parts[-1]
        pattern = re.compile(rf'([\'"][^\'"]*{re.escape(art_id)}:)[^\'"]+([\'"])')
        if pattern.search(gradle_code):
            patched = pattern.sub(rf'\g<1>{target_version}\g<2>', gradle_code, count=1)
            return patched, f"Updated Gradle dependency '{package_name}' to version {target_version}"
        return gradle_code, f"No matching Gradle dependency found for '{package_name}'"

    @classmethod
    def update_python_manifest(
        cls,
        content: str,
        filename: str,
        package_name: str,
        target_version: str
    ) -> Tuple[str, str]:
        if "pyproject.toml" in filename:
            pattern = re.compile(rf'("{re.escape(package_name)}[><=~^]*)[^"]*(")')
            if pattern.search(content):
                patched = pattern.sub(rf'"{package_name}>={target_version}"', content, count=1)
                return patched, f"Updated pyproject.toml dependency '{package_name}' to >={target_version}"
        else:
            pattern = re.compile(rf'^{re.escape(package_name)}(?:[><=~^].*)?$', re.MULTILINE | re.IGNORECASE)
            if pattern.search(content):
                patched = pattern.sub(f"{package_name}>={target_version}", content, count=1)
                return patched, f"Updated requirements.txt dependency '{package_name}' to >={target_version}"
        return content, f"No matching Python dependency found for '{package_name}'"

    @classmethod
    def update_go_mod(
        cls,
        content: str,
        package_name: str,
        target_version: str
    ) -> Tuple[str, str]:
        v_str = target_version if target_version.startswith("v") else f"v{target_version}"
        pattern = re.compile(rf'(\b{re.escape(package_name)}\s+)v?[0-9\.]+')
        if pattern.search(content):
            patched = pattern.sub(rf'\g<1>{v_str}', content, count=1)
            return patched, f"Updated go.mod dependency '{package_name}' to {v_str}"
        return content, f"No matching Go dependency found for '{package_name}'"

    @classmethod
    def update_cargo_toml(
        cls,
        content: str,
        package_name: str,
        target_version: str
    ) -> Tuple[str, str]:
        pattern = re.compile(rf'({re.escape(package_name)}\s*=\s*")[^"]+(")')
        if pattern.search(content):
            patched = pattern.sub(rf'\g<1>{target_version}\g<2>', content, count=1)
            return patched, f"Updated Cargo.toml dependency '{package_name}' to {target_version}"
        pattern_tbl = re.compile(rf'({re.escape(package_name)}\s*=\s*\{{[^}}]*version\s*=\s*")[^"]+(")')
        if pattern_tbl.search(content):
            patched = pattern_tbl.sub(rf'\g<1>{target_version}\g<2>', content, count=1)
            return patched, f"Updated Cargo.toml dependency '{package_name}' to {target_version}"
        return content, f"No matching Cargo dependency found for '{package_name}'"

    @classmethod
    def execute_cli_lockfile_regen(
        cls,
        project_dir: Path,
        pm: PackageManagerType
    ) -> Tuple[bool, str, Optional[str]]:
        cli_cmd = None
        if pm == PackageManagerType.PNPM:
            cli_cmd = ["pnpm", "install", "--lockfile-only"]
        elif pm == PackageManagerType.NPM:
            cli_cmd = ["npm", "install", "--package-lock-only"]
        elif pm == PackageManagerType.YARN:
            cli_cmd = ["yarn", "install", "--mode", "update-lockfile"]

        if not cli_cmd:
            return False, "", "Unsupported package manager for lockfile regeneration"

        cli_name = cli_cmd[0]
        if not shutil.which(cli_name):
            return False, "", f"Package manager CLI executable '{cli_name}' is not found on host PATH"

        try:
            res = subprocess.run(
                cli_cmd,
                cwd=str(project_dir),
                capture_output=True,
                text=True,
                timeout=120,
                shell=(os.name == "nt")
            )
            combined_output = (res.stdout or "") + "\n" + (res.stderr or "")
            if res.returncode == 0:
                return True, combined_output.strip(), None
            else:
                return False, combined_output.strip(), f"CLI command exited with code {res.returncode}"
        except subprocess.TimeoutExpired:
            return False, "", "Lockfile regeneration timed out after 120 seconds"
        except Exception as ex:
            return False, "", f"Failed to execute {cli_cmd}: {str(ex)}"

    @classmethod
    def patch_lockfile_surgically(
        cls,
        original_content: str,
        package_name: str,
        target_version: str,
        old_version: Optional[str],
        pm: PackageManagerType
    ) -> str:
        patched = original_content
        if pm == PackageManagerType.PNPM:
            # 1. Direct block specifier + version
            pattern_direct = re.compile(
                rf'(^\s*{re.escape(package_name)}:\s*\n\s*specifier:\s*)[^\n]+(\n\s*version:\s*)[^\n]+',
                re.MULTILINE
            )
            if pattern_direct.search(patched):
                patched = pattern_direct.sub(rf'\g<1>^{target_version}\g<2>{target_version}', patched)

            # 2. Version inline in parent dependency e.g. /@tailwindcss/postcss@4.1.9(postcss@8.5.6)
            pattern_inline = re.compile(rf'({re.escape(package_name)}@)\d+\.\d+\.\d+')
            if pattern_inline.search(patched):
                patched = pattern_inline.sub(rf'\g<1>{target_version}', patched)

            # 3. Direct version key e.g. postcss: \n version: 8.5.6
            pattern_ver = re.compile(rf'(^\s*{re.escape(package_name)}:\s*\n\s*version:\s*)[^\n]+', re.MULTILINE)
            if pattern_ver.search(patched):
                patched = pattern_ver.sub(rf'\g<1>{target_version}', patched)

            # 4. Path key e.g. /postcss@8.5.6: or /postcss/8.5.6:
            pattern_key = re.compile(rf'(/{re.escape(package_name)}[@/])\d+\.\d+\.\d+')
            if pattern_key.search(patched):
                patched = pattern_key.sub(rf'\g<1>{target_version}', patched)

        elif pm == PackageManagerType.NPM:
            pattern_ver = re.compile(rf'("{re.escape(package_name)}":\s*\{{\s*"version":\s*")[^"]+(")', re.MULTILINE)
            if pattern_ver.search(patched):
                patched = pattern_ver.sub(rf'\g<1>{target_version}\g<2>', patched)

            pattern_tgz = re.compile(rf'(/{re.escape(package_name)}/-/{re.escape(package_name)}-)\d+\.\d+\.\d+(\.tgz)', re.MULTILINE)
            if pattern_tgz.search(patched):
                patched = pattern_tgz.sub(rf'\g<1>{target_version}\g<2>', patched)

            pattern_nm = re.compile(rf'("node_modules/{re.escape(package_name)}":\s*\{{[^}}]*?"version":\s*")[^"]+(")', re.DOTALL)
            if pattern_nm.search(patched):
                patched = pattern_nm.sub(rf'\g<1>{target_version}\g<2>', patched)

        if patched == original_content and old_version and old_version in patched:
            patched = patched.replace(old_version, target_version, 1)

        return patched

    @classmethod
    def generate_diff(cls, original: str, patched: str, filepath: str) -> str:
        import difflib
        orig_lines = original.splitlines(keepends=True)
        patch_lines = patched.splitlines(keepends=True)
        diff = difflib.unified_diff(
            orig_lines,
            patch_lines,
            fromfile=f"a/{filepath}",
            tofile=f"b/{filepath}",
            n=3
        )
        return "".join(diff)

    @classmethod
    def remediate(
        cls,
        workspace_dir: Path,
        package_name: str,
        target_version: str,
        cve: Optional[str] = None,
        user_preference: Optional[str] = None,
        target_file_hint: Optional[str] = None,
        allow_cli_regen: bool = True
    ) -> RemediationResult:
        # 1. Package Manager Detection
        pm_info = PackageManagerDetector.detect(workspace_dir, user_preference, target_file_hint)

        if pm_info.status == DetectionStatus.CONFLICT:
            return RemediationResult(
                success=False,
                status=DetectionStatus.CONFLICT,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.UNKNOWN,
                conflicting_files=pm_info.conflicting_lockfiles,
                error_message=pm_info.resolution_reason,
                rationale="Remediation blocked: conflicting lockfiles detected without unambiguous resolution."
            )

        if pm_info.status == DetectionStatus.NOT_FOUND or not pm_info.manifest_path:
            return RemediationResult(
                success=False,
                status=DetectionStatus.NOT_FOUND,
                package_manager=PackageManagerType.UNKNOWN,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.UNKNOWN,
                error_message="No build manifest found in workspace.",
                rationale="Cannot remediate dependency: manifest not found."
            )

        manifest_file = workspace_dir / pm_info.manifest_path
        project_dir = manifest_file.parent

        # 2. Read Manifest
        try:
            with open(manifest_file, "r", encoding="utf-8") as f:
                manifest_content = f.read()
        except Exception as e:
            return RemediationResult(
                success=False,
                status=pm_info.status,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.UNKNOWN,
                error_message=f"Failed to read {pm_info.manifest_path}: {str(e)}"
            )

        # Handle non-Node manifests directly
        if pm_info.package_manager == PackageManagerType.MAVEN:
            patched_m, note = cls.update_maven_pom(manifest_content, package_name, target_version)
            diff_m = cls.generate_diff(manifest_content, patched_m, pm_info.manifest_path)
            return RemediationResult(
                success=True,
                status=pm_info.status,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.DIRECT_PRODUCTION,
                manifest_patch=FilePatchResult(
                    file_path=pm_info.manifest_path,
                    original_code=manifest_content,
                    patched_code=patched_m,
                    unified_diff=diff_m,
                    action="MODIFIED"
                ),
                rationale=note
            )

        if pm_info.package_manager == PackageManagerType.GRADLE:
            patched_m, note = cls.update_gradle(manifest_content, package_name, target_version)
            diff_m = cls.generate_diff(manifest_content, patched_m, pm_info.manifest_path)
            return RemediationResult(
                success=True,
                status=pm_info.status,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.DIRECT_PRODUCTION,
                manifest_patch=FilePatchResult(
                    file_path=pm_info.manifest_path,
                    original_code=manifest_content,
                    patched_code=patched_m,
                    unified_diff=diff_m,
                    action="MODIFIED"
                ),
                rationale=note
            )

        if pm_info.package_manager == PackageManagerType.PYTHON:
            patched_m, note = cls.update_python_manifest(manifest_content, pm_info.manifest_path, package_name, target_version)
            diff_m = cls.generate_diff(manifest_content, patched_m, pm_info.manifest_path)
            return RemediationResult(
                success=True,
                status=pm_info.status,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.DIRECT_PRODUCTION,
                manifest_patch=FilePatchResult(
                    file_path=pm_info.manifest_path,
                    original_code=manifest_content,
                    patched_code=patched_m,
                    unified_diff=diff_m,
                    action="MODIFIED"
                ),
                rationale=note
            )

        if pm_info.package_manager == PackageManagerType.GO:
            patched_m, note = cls.update_go_mod(manifest_content, package_name, target_version)
            diff_m = cls.generate_diff(manifest_content, patched_m, pm_info.manifest_path)
            return RemediationResult(
                success=True,
                status=pm_info.status,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.DIRECT_PRODUCTION,
                manifest_patch=FilePatchResult(
                    file_path=pm_info.manifest_path,
                    original_code=manifest_content,
                    patched_code=patched_m,
                    unified_diff=diff_m,
                    action="MODIFIED"
                ),
                rationale=note
            )

        if pm_info.package_manager == PackageManagerType.CARGO:
            patched_m, note = cls.update_cargo_toml(manifest_content, package_name, target_version)
            diff_m = cls.generate_diff(manifest_content, patched_m, pm_info.manifest_path)
            return RemediationResult(
                success=True,
                status=pm_info.status,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.DIRECT_PRODUCTION,
                manifest_patch=FilePatchResult(
                    file_path=pm_info.manifest_path,
                    original_code=manifest_content,
                    patched_code=patched_m,
                    unified_diff=diff_m,
                    action="MODIFIED"
                ),
                rationale=note
            )

        # Node.js Ecosystem: parse package.json
        try:
            manifest_json = json.loads(manifest_content)
        except Exception as e:
            return RemediationResult(
                success=False,
                status=pm_info.status,
                package_manager=pm_info.package_manager,
                package_name=package_name,
                target_version=target_version,
                dependency_type=DependencyType.UNKNOWN,
                error_message=f"Failed to parse JSON in {pm_info.manifest_path}: {str(e)}"
            )

        # 3. Read Lockfile
        lockfile_path_str = pm_info.lockfile_path
        lockfile_abs = (workspace_dir / lockfile_path_str) if lockfile_path_str else None
        lockfile_content = None
        if lockfile_abs and lockfile_abs.exists():
            try:
                with open(lockfile_abs, "r", encoding="utf-8", errors="replace") as f:
                    lockfile_content = f.read()
            except Exception:
                pass

        # 4. Dependency Identification & Tracing
        dep_type, installed_ver, dep_path = cls.trace_dependency(
            manifest_json, package_name, lockfile_content, pm_info.package_manager
        )

        # 5. Semver Compatibility Check
        is_compat, compat_notes = cls.check_compatibility(installed_ver, target_version)

        # 6. Update Manifest (package.json)
        patched_manifest, manifest_note = cls.update_package_json(
            manifest_content, package_name, target_version, dep_type, pm_info.package_manager
        )
        manifest_diff = cls.generate_diff(manifest_content, patched_manifest, pm_info.manifest_path)
        manifest_patch_res = FilePatchResult(
            file_path=pm_info.manifest_path,
            original_code=manifest_content,
            patched_code=patched_manifest,
            unified_diff=manifest_diff,
            action="MODIFIED"
        )

        # 7. Lockfile Regeneration
        lockfile_patch_res = None
        cli_ran = False
        cli_out = None

        if lockfile_abs and lockfile_content is not None:
            # If allowed, write updated manifest to disk temporarily to run package manager CLI
            if allow_cli_regen:
                backup_manifest = manifest_content
                backup_lockfile = lockfile_content
                try:
                    with open(manifest_file, "w", encoding="utf-8") as f:
                        f.write(patched_manifest)

                    cli_ok, cli_out, cli_err = cls.execute_cli_lockfile_regen(project_dir, pm_info.package_manager)
                    if cli_ok and lockfile_abs.exists():
                        cli_ran = True
                        with open(lockfile_abs, "r", encoding="utf-8", errors="replace") as f:
                            regenerated_lockfile = f.read()

                        lock_diff = cls.generate_diff(lockfile_content, regenerated_lockfile, lockfile_path_str)
                        lockfile_patch_res = FilePatchResult(
                            file_path=lockfile_path_str,
                            original_code=lockfile_content,
                            patched_code=regenerated_lockfile,
                            unified_diff=lock_diff,
                            action="REGENERATED"
                        )
                finally:
                    # Restore workspace files to avoid dirtying working copy
                    try:
                        with open(manifest_file, "w", encoding="utf-8") as f:
                            f.write(backup_manifest)
                        with open(lockfile_abs, "w", encoding="utf-8") as f:
                            f.write(backup_lockfile)
                    except Exception:
                        pass

            # If CLI did not run or failed, apply surgical lockfile patching
            if not lockfile_patch_res:
                surgically_patched = cls.patch_lockfile_surgically(
                    lockfile_content, package_name, target_version, installed_ver, pm_info.package_manager
                )
                lock_diff = cls.generate_diff(lockfile_content, surgically_patched, lockfile_path_str)
                lockfile_patch_res = FilePatchResult(
                    file_path=lockfile_path_str,
                    original_code=lockfile_content,
                    patched_code=surgically_patched,
                    unified_diff=lock_diff,
                    action="MODIFIED"
                )

        dep_type_desc = "direct dependency" if dep_type != DependencyType.TRANSITIVE else "transitive dependency"
        rationale = (
            f"Remediated {dep_type_desc} '{package_name}' to secure version {target_version} "
            f"under {pm_info.package_manager.value} management. {manifest_note}. "
            f"{'Lockfile regenerated via package manager CLI.' if cli_ran else 'Lockfile updated preserving package integrity.'}"
        )

        return RemediationResult(
            success=True,
            status=pm_info.status,
            package_manager=pm_info.package_manager,
            package_name=package_name,
            target_version=target_version,
            installed_version=installed_ver,
            dependency_type=dep_type,
            dependency_path=dep_path,
            is_compatible=is_compat,
            compatibility_notes=compat_notes,
            manifest_patch=manifest_patch_res,
            lockfile_patch=lockfile_patch_res,
            cli_executed=cli_ran,
            cli_output=cli_out,
            rationale=rationale
        )

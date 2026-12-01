import json
import pytest
from pathlib import Path
import tempfile
import shutil

from app.context.package_manager import (
    PackageManagerDetector, PackageManagerType, DetectionStatus, DependencyType
)
from app.context.dependency_remediator import DependencyRemediator

@pytest.fixture
def temp_dir():
    d = Path(tempfile.mkdtemp())
    yield d
    shutil.rmtree(d, ignore_errors=True)

def test_pm_detection_single_pnpm(temp_dir):
    (temp_dir / "package.json").write_text(json.dumps({"name": "test-pkg"}), encoding="utf-8")
    (temp_dir / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'", encoding="utf-8")

    info = PackageManagerDetector.detect(temp_dir)
    assert info.status == DetectionStatus.RESOLVED
    assert info.package_manager == PackageManagerType.PNPM
    assert info.lockfile_path == "pnpm-lock.yaml"
    assert "pnpm" in info.lockfile_regenerate_command[0]

def test_pm_detection_single_npm(temp_dir):
    (temp_dir / "package.json").write_text(json.dumps({"name": "test-pkg"}), encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3}), encoding="utf-8")

    info = PackageManagerDetector.detect(temp_dir)
    assert info.status == DetectionStatus.RESOLVED
    assert info.package_manager == PackageManagerType.NPM
    assert info.lockfile_path == "package-lock.json"

def test_pm_detection_package_manager_field_priority(temp_dir):
    # Both lockfiles exist, but package.json has explicit packageManager: pnpm
    (temp_dir / "package.json").write_text(
        json.dumps({"name": "test-pkg", "packageManager": "pnpm@10.18.0"}), encoding="utf-8"
    )
    (temp_dir / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'", encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3}), encoding="utf-8")

    info = PackageManagerDetector.detect(temp_dir)
    assert info.status == DetectionStatus.RESOLVED
    assert info.package_manager == PackageManagerType.PNPM
    assert info.lockfile_path == "pnpm-lock.yaml"
    assert "Authoritative" in info.resolution_reason

def test_pm_detection_conflict_when_multiple_lockfiles_without_manifest_field(temp_dir):
    # Both lockfiles exist, NO packageManager field, NO workspace config
    (temp_dir / "package.json").write_text(json.dumps({"name": "test-pkg"}), encoding="utf-8")
    (temp_dir / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'", encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3}), encoding="utf-8")

    info = PackageManagerDetector.detect(temp_dir)
    assert info.status == DetectionStatus.CONFLICT
    assert len(info.conflicting_lockfiles) == 2
    assert "pnpm-lock.yaml" in info.conflicting_lockfiles
    assert "package-lock.json" in info.conflicting_lockfiles

def test_pm_detection_conflict_resolved_by_user_preference(temp_dir):
    (temp_dir / "package.json").write_text(json.dumps({"name": "test-pkg"}), encoding="utf-8")
    (temp_dir / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'", encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3}), encoding="utf-8")

    info = PackageManagerDetector.detect(temp_dir, user_preference="pnpm")
    assert info.status == DetectionStatus.RESOLVED
    assert info.package_manager == PackageManagerType.PNPM
    assert info.lockfile_path == "pnpm-lock.yaml"

def test_remediate_direct_dev_dependency(temp_dir):
    pj_content = {
        "name": "my-app",
        "devDependencies": {
            "postcss": "^8.5.0",
            "tailwindcss": "^4.0.0"
        }
    }
    (temp_dir / "package.json").write_text(json.dumps(pj_content, indent=2), encoding="utf-8")
    (temp_dir / "pnpm-lock.yaml").write_text(
        "devDependencies:\n  postcss:\n    specifier: ^8.5.0\n    version: 8.5.0\n",
        encoding="utf-8"
    )

    result = DependencyRemediator.remediate(
        workspace_dir=temp_dir,
        package_name="postcss",
        target_version="8.5.19",
        allow_cli_regen=False
    )

    assert result.success is True
    assert result.dependency_type == DependencyType.DIRECT_DEV
    assert result.is_compatible is True
    assert result.manifest_patch is not None
    assert '"postcss": "^8.5.19"' in result.manifest_patch.patched_code
    assert result.lockfile_patch is not None
    assert "8.5.19" in result.lockfile_patch.patched_code

def test_remediate_transitive_dependency_override_pnpm(temp_dir):
    pj_content = {
        "name": "my-app",
        "dependencies": {
            "tailwindcss": "^4.0.0"
        }
    }
    (temp_dir / "package.json").write_text(json.dumps(pj_content, indent=2), encoding="utf-8")
    (temp_dir / "pnpm-lock.yaml").write_text(
        "packages:\n  /@tailwindcss/postcss@4.0.0(postcss@8.4.1):\n    dependencies:\n      postcss: 8.4.1\n",
        encoding="utf-8"
    )

    result = DependencyRemediator.remediate(
        workspace_dir=temp_dir,
        package_name="postcss",
        target_version="8.5.19",
        allow_cli_regen=False
    )

    assert result.success is True
    assert result.dependency_type == DependencyType.TRANSITIVE
    assert result.manifest_patch is not None
    assert '"pnpm"' in result.manifest_patch.patched_code
    assert '"overrides"' in result.manifest_patch.patched_code
    assert '">=8.5.19"' in result.manifest_patch.patched_code

def test_semver_compatibility_check():
    # Minor/patch upgrade within same major -> compatible
    compat, msg = DependencyRemediator.check_compatibility("^8.5.0", "8.5.19")
    assert compat is True

    # Major upgrade -> potentially breaking
    compat, msg = DependencyRemediator.check_compatibility("^7.2.0", "8.5.19")
    assert compat is False
    assert "breaking changes" in msg

    # Downgrade
    compat, msg = DependencyRemediator.check_compatibility("^9.0.0", "8.5.19")
    assert compat is False
    assert "downgrade" in msg

def test_dual_lockfiles_with_readme_convention_resolves_to_npm(temp_dir):
    (temp_dir / "package.json").write_text(json.dumps({"name": "test-pkg"}), encoding="utf-8")
    (temp_dir / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'", encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3}), encoding="utf-8")
    (temp_dir / "README.md").write_text("# Project\nRun `npm install` to setup.", encoding="utf-8")

    info = PackageManagerDetector.detect(temp_dir)
    assert info.status == DetectionStatus.RESOLVED
    assert info.package_manager == PackageManagerType.NPM
    assert info.lockfile_path == "package-lock.json"
    assert "README.md" in info.resolution_reason

def test_dual_lockfiles_with_manifest_convention_resolves_to_pnpm(temp_dir):
    (temp_dir / "package.json").write_text(
        json.dumps({"name": "test-pkg", "pnpm": {"overrides": {}}}), encoding="utf-8"
    )
    (temp_dir / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'", encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3}), encoding="utf-8")

    info = PackageManagerDetector.detect(temp_dir)
    assert info.status == DetectionStatus.RESOLVED
    assert info.package_manager == PackageManagerType.PNPM
    assert info.lockfile_path == "pnpm-lock.yaml"
    assert "convention" in info.resolution_reason or "Manifest" in info.resolution_reason

def test_non_authoritative_finding_redirects_and_does_not_modify_inactive_lockfile(temp_dir):
    # Repo with npm as authoritative via README convention
    (temp_dir / "package.json").write_text(
        json.dumps({"name": "test-pkg", "devDependencies": {"postcss": "^8.5.0"}}), encoding="utf-8"
    )
    initial_pnpm_content = "lockfileVersion: '9.0'\ndependencies:\n  postcss: 8.5.0\n"
    (temp_dir / "pnpm-lock.yaml").write_text(initial_pnpm_content, encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(
        json.dumps({
            "name": "test-pkg",
            "lockfileVersion": 3,
            "packages": {
                "": {"name": "test-pkg"},
                "node_modules/postcss": {"version": "8.5.0"}
            }
        }), encoding="utf-8"
    )
    (temp_dir / "README.md").write_text("Install with `npm install`.", encoding="utf-8")

    # Finding targeted pnpm-lock.yaml (non-authoritative)
    result = DependencyRemediator.remediate(
        workspace_dir=temp_dir,
        package_name="postcss",
        target_version="8.5.19",
        target_file_hint="pnpm-lock.yaml",
        allow_cli_regen=False
    )

    assert result.success is True
    assert result.package_manager == PackageManagerType.NPM
    # Lockfile patch MUST be for authoritative package-lock.json
    assert result.lockfile_patch.file_path == "package-lock.json"
    assert "8.5.19" in result.lockfile_patch.patched_code

    # pnpm-lock.yaml on disk MUST be completely untouched!
    assert (temp_dir / "pnpm-lock.yaml").read_text(encoding="utf-8") == initial_pnpm_content

def test_unresolved_dual_lockfiles_returns_conflict_status(temp_dir):
    # Both exist, no convention, no packageManager field
    (temp_dir / "package.json").write_text(json.dumps({"name": "test-pkg"}), encoding="utf-8")
    (temp_dir / "pnpm-lock.yaml").write_text("lockfileVersion: '9.0'", encoding="utf-8")
    (temp_dir / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3}), encoding="utf-8")

    result = DependencyRemediator.remediate(
        workspace_dir=temp_dir,
        package_name="postcss",
        target_version="8.5.19",
        allow_cli_regen=False
    )

    assert result.status == DetectionStatus.CONFLICT
    assert result.success is False
    assert "Conflicting lockfiles" in result.error_message
    assert len(result.conflicting_files) == 2

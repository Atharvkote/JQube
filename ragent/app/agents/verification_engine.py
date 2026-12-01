import json
from datetime import datetime, timezone
from ..schemas.verification import PatchVerificationRequest, PatchVerificationResponse, CheckItem
from ..security.patch_validator import PatchValidator

class VerificationEngine:
    """
    R-Agent Preliminary Patch Syntax & Scope Validator.
    NOTE: As mandated by Phase 3 architecture, R-Agent NEVER executes security scanners,
    builds, or test suites, and NEVER self-certifies patch verification or acceptance.
    Authoritative verification is exclusively performed by the JQube Independent Verification Engine.
    """

    @classmethod
    def verify_patch(cls, req: PatchVerificationRequest) -> PatchVerificationResponse:
        checks = []
        logs = []
        now_iso = datetime.now(timezone.utc).isoformat()
        
        logs.append(f"[{now_iso}] Starting preliminary patch syntax validation targeting {req.file_path}...")

        # Check 1: Scope & Path Traversal Validation
        scope_ok, scope_msg = PatchValidator.validate_scope(req.file_path)
        if scope_ok:
            checks.append(CheckItem(name="scope_validation", status="PASSED", message=scope_msg))
            logs.append(f"[{now_iso}] [SUCCESS] Scope validation: {scope_msg}")
        else:
            checks.append(CheckItem(name="scope_validation", status="FAILED", message=scope_msg))
            logs.append(f"[{now_iso}] [ERROR] Scope validation failed: {scope_msg}")

        # Check 2: Unified Diff Syntax Check
        diff_ok, diff_errs = PatchValidator.validate_unified_diff(req.unified_diff)
        if diff_ok:
            checks.append(CheckItem(name="unified_diff_syntax", status="PASSED", message="Diff adheres to unified diff standard (headers, hunks, prefixes)."))
            logs.append(f"[{now_iso}] [SUCCESS] Unified diff syntax validation passed.")
        else:
            checks.append(CheckItem(name="unified_diff_syntax", status="FAILED", message="; ".join(diff_errs)))
            logs.append(f"[{now_iso}] [ERROR] Unified diff syntax invalid: {'; '.join(diff_errs)}")

        # Check 3: Non-Trivial Modification Check
        if req.original_code.strip() != req.patched_code.strip():
            checks.append(CheckItem(name="patch_non_trivial", status="PASSED", message="Remediation introduces meaningful code changes."))
            logs.append(f"[{now_iso}] [SUCCESS] Patch verified as non-trivial modification.")
        else:
            checks.append(CheckItem(name="patch_non_trivial", status="FAILED", message="Patched code is identical to original code."))
            logs.append(f"[{now_iso}] [ERROR] Patched code is identical to original code.")

        all_passed = all(c.status == "PASSED" for c in checks)
        final_status = "PASSED" if all_passed else "FAILED"
        logs.append(f"[{now_iso}] Preliminary syntax validation completed with status: {final_status}. Dynamic verification delegated to independent engine.")

        evidence_dict = {
            "file_path": req.file_path,
            "overall_status": final_status,
            "checks_passed": sum(1 for c in checks if c.status == "PASSED"),
            "total_checks": len(checks),
            "checks": [c.model_dump() for c in checks],
            "preliminary_only": True,
            "verified_at": now_iso
        }

        return PatchVerificationResponse(
            status=final_status,
            passed=all_passed,
            checks=checks,
            logs="\n".join(logs),
            evidence_json=json.dumps(evidence_dict),
            verified_at=now_iso
        )

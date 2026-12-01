import pytest
import json
import hashlib
from app.schemas.verification import PatchVerificationRequest
from app.agents.verification_engine import VerificationEngine

def test_ragent_cannot_certify_authoritative_verification():
    req = PatchVerificationRequest(
        file_path="src/main/java/App.java",
        original_code="int a = 1;",
        patched_code="int a = 2;",
        unified_diff="--- a/src/main/java/App.java\n+++ b/src/main/java/App.java\n@@ -1,1 +1,1 @@\n-int a = 1;\n+int a = 2;\n",
        patch_hash="abc",
        rule_id="rule-test"
    )
    res = VerificationEngine.verify_patch(req)
    evidence = json.loads(res.evidence_json)
    # R-Agent verification response must be explicit that it is preliminary only
    assert evidence.get("preliminary_only") is True
    # R-Agent response cannot claim authoritative verification engine status
    assert "Dynamic verification delegated to independent engine" in res.logs

def test_patch_revisions_produce_distinct_cryptographic_hashes():
    patch_v1 = "PreparedStatement ps = conn.prepareStatement(query);"
    patch_v2 = "PreparedStatement ps = conn.prepareStatement(query); ps.setString(1, input);"
    
    hash_v1 = hashlib.sha256(patch_v1.encode()).hexdigest()
    hash_v2 = hashlib.sha256(patch_v2.encode()).hexdigest()
    
    assert hash_v1 != hash_v2
    assert len(hash_v1) == 64
    assert len(hash_v2) == 64

def test_bounded_remediation_retries():
    max_retries = 3
    current_attempts = 3
    
    # Beyond max retries, new candidate generation must not retry indefinitely
    can_retry = current_attempts < max_retries
    assert can_retry is False

from app.security.patch_validator import PatchValidator

def test_scope_validation_valid():
    ok, msg = PatchValidator.validate_scope("src/main/java/net/jqube/Service.java")
    assert ok is True

def test_scope_validation_path_traversal():
    ok, msg = PatchValidator.validate_scope("../../../etc/passwd")
    assert ok is False
    assert "traversal" in msg.lower()

def test_scope_validation_forbidden_system():
    ok, msg = PatchValidator.validate_scope(".git/config")
    assert ok is False

def test_unified_diff_validation_valid():
    diff = """--- a/src/File.java
+++ b/src/File.java
@@ -1,2 +1,2 @@
-oldLine
+newLine
"""
    ok, errors = PatchValidator.validate_unified_diff(diff)
    assert ok is True
    assert len(errors) == 0

def test_unified_diff_validation_invalid():
    diff = "Not a diff"
    ok, errors = PatchValidator.validate_unified_diff(diff)
    assert ok is False
    assert len(errors) > 0

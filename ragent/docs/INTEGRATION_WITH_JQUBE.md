# Integration With JQube Platform Specification

## 1. Multi-Service Architecture Context

JQube is an evidence-gated, policy-governed automated security remediation platform consisting of four core components:

1. **`JQUBE-server`** (Java / Spring Boot): Owns authorization, scan lifecycle, remediation policies, human approval gates, audit persistence, and GitHub PR delivery.
2. **`JQube-scanner`** (Java / Spring Boot): Independent scanning service executing Semgrep (SAST), Trivy (Dependencies), and Gitleaks (Secrets), plus independent patch verification.
3. **`ragent`** (Python / FastAPI): AI remediation engine responsible for repository comprehension, patch synthesis, multi-perspective review, and self-correction.
4. **`JQube-client`** (React / TypeScript): Enterprise security dashboard.

---

## 2. Platform Remediation Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Git Repository
    participant Scanner as JQube Scanner
    participant Server as JQUBE Server
    participant RAgent as R-Agent Service
    participant Human as Security Approver
    participant GitHub as GitHub Delivery

    Dev->>Scanner: Trigger Repository Security Scan
    Scanner->>Server: Report Vulnerabilities (e.g. CWE-89 SQLi)
    Server->>RAgent: POST /api/v1/workflows/remediation/pipeline
    RAgent-->>Server: Return Candidate Patch & Review Report
    
    Server->>Scanner: Independent Verification (Isolated Container)
    Scanner->>Scanner: Rescan with Semgrep & Run Test Suite
    
    alt Verification Fails (Regression or Unresolved Finding)
        Scanner-->>Server: Verification Failed (Findings & Build Logs)
        Server->>RAgent: POST /api/v1/workflows/{id}/verification-feedback
        RAgent->>RAgent: Formulate Targeted Correction
        RAgent-->>Server: Return Revised Candidate Patch
        Server->>Scanner: Re-verify Revised Patch
    end

    Scanner-->>Server: Verification Passed (Clean Evidence Gate)
    Server->>Human: Request Delivery Approval (Diff & Evidence)
    Human->>Server: Approve Delivery
    Server->>GitHub: Create Remediation Branch & Pull Request
```

---

## 3. Integration Contracts & Schemas

### 3.1 Finding Dispatch Contract
Sent by `JQUBE-server` to `R-Agent`:
```json
POST /api/v1/workflows/remediation/pipeline
{
  "workspace_path": "/var/jqube/repositories/org/repo-123",
  "workflow_id": "wf-remed-98765",
  "commit_sha": "d670460b4b4aece5915caf5c68d12f560a9fe3e4",
  "model_provider": "ollama",
  "finding": {
    "finding_id": "find-sqli-001",
    "rule_id": "java.sql.sqli",
    "title": "SQL Injection in User Query",
    "severity": "HIGH",
    "file_path": "src/main/java/net/jqube/UserRepository.java",
    "line_number": 34,
    "cwe": "CWE-89",
    "scanner": "semgrep",
    "code_snippet": "String query = \"SELECT * FROM users WHERE id = '\" + id + \"'\";"
  },
  "auto_remediate": true,
  "max_correction_rounds": 2
}
```

### 3.2 Candidate Artifact Contract
Returned by `R-Agent` to `JQUBE-server`:
```json
{
  "workflow_id": "wf-remed-98765",
  "final_status": "COMPLETED",
  "finding_id": "find-sqli-001",
  "patch_generation_result": {
    "generation_id": "gen-554433",
    "patch_hash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "changed_files": ["src/main/java/net/jqube/UserRepository.java"],
    "generated_file_changes": [
      {
        "file_path": "src/main/java/net/jqube/UserRepository.java",
        "unified_diff": "--- a/src/main/java/net/jqube/UserRepository.java\n+++ b/src/main/java/net/jqube/UserRepository.java\n@@ -34,1 +34,4 @@\n-String query = \"SELECT * FROM users WHERE id = '\" + id + \"'\";\n+String query = \"SELECT * FROM users WHERE id = ?\";\n+try (PreparedStatement pstmt = conn.prepareStatement(query)) {\n+    pstmt.setString(1, id);\n+}"
      }
    ]
  },
  "latest_review": {
    "review_status": "APPROVED_FOR_VERIFICATION",
    "review_round": 1
  }
}
```

### 3.3 Verification Feedback Webhook Contract
Sent by `JQUBE-server` to `R-Agent` when independent verification reports issues:
```json
POST /api/v1/workflows/wf-remed-98765/verification-feedback
{
  "feedback_id": "fb-8877",
  "idempotency_key": "jqube-server-v1-attempt-1",
  "workflow_id": "wf-remed-98765",
  "finding_id": "find-sqli-001",
  "generation_id": "gen-554433",
  "patch_hash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "verification_attempt_id": "verif-attempt-1",
  "verification_status": "FAILED",
  "feedback_category": "SECURITY_RESCAN_FINDING",
  "summary": "Independent Semgrep scan detected residual vulnerability",
  "failure_context": {
    "rule_id": "java.sql.sqli",
    "message": "Unescaped parameter passed to sub-statement",
    "affected_file": "src/main/java/net/jqube/UserRepository.java",
    "line_number": 36
  },
  "affected_files": ["src/main/java/net/jqube/UserRepository.java"],
  "created_at": "2026-11-15T00:05:00Z"
}
```

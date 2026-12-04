-- =========================================================================================
-- Flyway Migration: V22__Production_Performance_Indexes_And_Retention.sql
-- Description: Establishes high-performance composite indexes for real-time dashboards,
--              finding correlation, audit retention, and automated log lifecycle management.
-- =========================================================================================

-- 1. High-Performance Composite Indexes for Findings & Dashboards
CREATE INDEX IF NOT EXISTS idx_scan_findings_qube_status 
    ON scan_findings(qube_id, status);

CREATE INDEX IF NOT EXISTS idx_scan_findings_qube_sev_stat 
    ON scan_findings(qube_id, severity, status);

CREATE INDEX IF NOT EXISTS idx_scan_findings_cve 
    ON scan_findings(cve) WHERE cve IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_scan_findings_rule_id 
    ON scan_findings(rule_id);

CREATE INDEX IF NOT EXISTS idx_scan_findings_created_at 
    ON scan_findings(created_at DESC);

-- 2. Performance Indexes for Remediation Campaigns & Candidates
CREATE INDEX IF NOT EXISTS idx_remediation_campaigns_qube_status 
    ON remediation_campaigns(qube_id, status);

CREATE INDEX IF NOT EXISTS idx_remediation_campaigns_created_at 
    ON remediation_campaigns(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_remediation_candidates_qube_status 
    ON remediation_candidates(qube_id, status);

-- 3. Performance Indexes for Evidence Gate & Baselines
CREATE INDEX IF NOT EXISTS idx_verification_evidence_run_status 
    ON verification_evidence(verification_run_id, status);

CREATE INDEX IF NOT EXISTS idx_verification_evidence_created 
    ON verification_evidence(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_verification_audit_qube_created 
    ON verification_audit_events(qube_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_verification_baselines_qube_commit 
    ON verification_baselines(qube_id, commit_sha);

-- 4. Performance Indexes for Pipeline Executions & Webhooks
CREATE INDEX IF NOT EXISTS idx_pipeline_exec_qube_status_created 
    ON pipeline_executions(qube_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pipeline_exec_commit 
    ON pipeline_executions(commit_sha);

CREATE INDEX IF NOT EXISTS idx_github_webhook_deliveries_repo_created 
    ON github_webhook_deliveries(repository_full_name, created_at DESC);

-- 5. Data Retention Policies Table (Automated Data Lifecycle)
CREATE TABLE IF NOT EXISTS data_retention_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_target VARCHAR(50) NOT NULL UNIQUE, -- e.g. 'SCAN_LOGS', 'WEBHOOK_DELIVERIES', 'PIPELINE_LOGS'
    retention_days INTEGER NOT NULL DEFAULT 90,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_purged_at TIMESTAMP WITH TIME ZONE,
    last_purged_count BIGINT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO data_retention_policies (policy_target, retention_days, is_active)
VALUES 
    ('SCAN_LOGS', 90, TRUE),
    ('WEBHOOK_DELIVERIES', 60, TRUE),
    ('PIPELINE_LOGS', 90, TRUE)
ON CONFLICT (policy_target) DO NOTHING;

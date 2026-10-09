-- V13: Create Security Reports, Vulnerability Intelligence, AI Analysis, and Remediation Tables

-- 1. Create security_reports table
CREATE TABLE IF NOT EXISTS security_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_job_id UUID NOT NULL,
    qube_id UUID NOT NULL,
    overall_risk_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    risk_rating VARCHAR(30) NOT NULL DEFAULT 'LOW',
    executive_summary TEXT,
    summary_json TEXT,
    report_html TEXT,
    generated_by UUID,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_security_reports_scan_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_security_reports_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_security_reports_scan_job
    ON security_reports(scan_job_id);

CREATE INDEX IF NOT EXISTS idx_security_reports_qube
    ON security_reports(qube_id);


-- 2. Create vulnerability_intelligence table
CREATE TABLE IF NOT EXISTS vulnerability_intelligence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cve_id VARCHAR(100),
    cwe_id VARCHAR(100),
    rule_id VARCHAR(255),
    tool_name VARCHAR(50),
    package_name VARCHAR(255),
    cvss_version VARCHAR(20),
    cvss_score DOUBLE PRECISION,
    cvss_vector VARCHAR(100),
    attack_vector VARCHAR(50),
    attack_complexity VARCHAR(50),
    privileges_required VARCHAR(50),
    user_interaction VARCHAR(50),
    scope VARCHAR(50),
    confidentiality_impact VARCHAR(50),
    integrity_impact VARCHAR(50),
    availability_impact VARCHAR(50),
    is_known_exploited BOOLEAN NOT NULL DEFAULT FALSE,
    source VARCHAR(100),
    source_url VARCHAR(1000),
    description TEXT,
    raw_data_json TEXT,
    cached_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_vuln_intel_cve
    ON vulnerability_intelligence(cve_id);

CREATE INDEX IF NOT EXISTS idx_vuln_intel_rule
    ON vulnerability_intelligence(rule_id);


-- 3. Create ai_analyses table
CREATE TABLE IF NOT EXISTS ai_analyses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    finding_id UUID NOT NULL,
    scan_job_id UUID NOT NULL,
    qube_id UUID NOT NULL,
    root_cause TEXT,
    vulnerability_explanation TEXT,
    attack_scenario TEXT,
    technical_impact TEXT,
    business_impact TEXT,
    confidence_score INT DEFAULT 90,
    recommended_fix TEXT,
    verification_plan TEXT,
    contextual_priority VARCHAR(30) DEFAULT 'MEDIUM',
    priority_reasoning TEXT,
    model_provider VARCHAR(50),
    model_version VARCHAR(50),
    raw_response TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_ai_analyses_finding
        FOREIGN KEY (finding_id)
            REFERENCES scan_findings(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_ai_analyses_scan_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_ai_analyses_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ai_analyses_finding
    ON ai_analyses(finding_id);

CREATE INDEX IF NOT EXISTS idx_ai_analyses_scan_job
    ON ai_analyses(scan_job_id);


-- 4. Create remediation_candidates table
CREATE TABLE IF NOT EXISTS remediation_candidates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_job_id UUID NOT NULL,
    qube_id UUID NOT NULL,
    finding_id UUID,
    base_commit_sha VARCHAR(64) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PATCH_READY',
    title VARCHAR(255) NOT NULL,
    description TEXT,
    file_path VARCHAR(1000) NOT NULL,
    original_code TEXT,
    patched_code TEXT,
    unified_diff TEXT NOT NULL,
    rationale TEXT,
    patch_hash VARCHAR(64),
    model_provider VARCHAR(50),
    model_version VARCHAR(50),
    verification_status VARCHAR(50) NOT NULL DEFAULT 'NOT_RUN',
    verification_evidence_json TEXT,
    verification_logs TEXT,
    approved BOOLEAN NOT NULL DEFAULT FALSE,
    approved_at TIMESTAMP,
    approved_by UUID,
    rejection_reason TEXT,
    branch_name VARCHAR(255),
    commit_sha VARCHAR(64),
    pull_request_number VARCHAR(100),
    pull_request_url VARCHAR(1000),
    error_message TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_remediation_candidates_scan_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_candidates_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_candidates_finding
        FOREIGN KEY (finding_id)
            REFERENCES scan_findings(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_remediation_candidates_scan_job
    ON remediation_candidates(scan_job_id);

CREATE INDEX IF NOT EXISTS idx_remediation_candidates_qube
    ON remediation_candidates(qube_id);

CREATE INDEX IF NOT EXISTS idx_remediation_candidates_finding
    ON remediation_candidates(finding_id);

CREATE INDEX IF NOT EXISTS idx_remediation_candidates_status
    ON remediation_candidates(status);


-- 5. Create remediation_audit_logs table
CREATE TABLE IF NOT EXISTS remediation_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL,
    action VARCHAR(50) NOT NULL,
    actor_id UUID,
    message TEXT NOT NULL,
    details_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_remediation_audit_logs_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_remediation_audit_candidate
    ON remediation_audit_logs(candidate_id);

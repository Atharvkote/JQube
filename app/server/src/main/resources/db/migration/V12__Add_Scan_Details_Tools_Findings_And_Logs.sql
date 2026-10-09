-- V12: Add Scan Details, Tool Runs, Findings, and Logs

-- 1. Extend scan_jobs table
ALTER TABLE scan_jobs
    ADD COLUMN IF NOT EXISTS scan_type VARCHAR(30) DEFAULT 'ALL',
    ADD COLUMN IF NOT EXISTS trigger_type VARCHAR(30) DEFAULT 'MANUAL',
    ADD COLUMN IF NOT EXISTS critical_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS high_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS medium_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS low_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS total_findings INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS result_location VARCHAR(1000);

-- 2. Create scan_tool_runs table
CREATE TABLE IF NOT EXISTS scan_tool_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_job_id UUID NOT NULL,
    tool_name VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    duration_ms BIGINT DEFAULT 0,
    findings_count INT DEFAULT 0,
    exit_code INT,
    error_message TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP,

    CONSTRAINT fk_scan_tool_runs_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scan_tool_runs_job
    ON scan_tool_runs(scan_job_id);

CREATE INDEX IF NOT EXISTS idx_scan_tool_runs_tool
    ON scan_tool_runs(tool_name);

-- 3. Create scan_findings table
CREATE TABLE IF NOT EXISTS scan_findings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_job_id UUID NOT NULL,
    qube_id UUID NOT NULL,
    tool_name VARCHAR(50) NOT NULL,
    rule_id VARCHAR(255) NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT,
    severity VARCHAR(30) NOT NULL,
    file_path VARCHAR(1000),
    line_start INT,
    line_end INT,
    cve VARCHAR(100),
    package_name VARCHAR(255),
    installed_version VARCHAR(100),
    fixed_version VARCHAR(100),
    fingerprint VARCHAR(255) NOT NULL,
    metadata_json TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_scan_findings_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_scan_findings_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_scan_findings_job
    ON scan_findings(scan_job_id);

CREATE INDEX IF NOT EXISTS idx_scan_findings_qube
    ON scan_findings(qube_id);

CREATE INDEX IF NOT EXISTS idx_scan_findings_fingerprint
    ON scan_findings(fingerprint);

CREATE INDEX IF NOT EXISTS idx_scan_findings_severity
    ON scan_findings(severity);

-- 4. Create scan_logs table
CREATE TABLE IF NOT EXISTS scan_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scan_job_id UUID,
    qube_id UUID NOT NULL,
    source VARCHAR(50) NOT NULL,
    log_level VARCHAR(20) NOT NULL DEFAULT 'INFO',
    event_type VARCHAR(50),
    message TEXT NOT NULL,
    timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sequence_num BIGINT,

    CONSTRAINT fk_scan_logs_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_scan_logs_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_qube_time
    ON scan_logs(qube_id, timestamp);

CREATE INDEX IF NOT EXISTS idx_scan_logs_job_time
    ON scan_logs(scan_job_id, timestamp);

-- V14: Add Scan Report Checksum, Schema Version, Finding Details (CWE, CVSS, Remediation), and Idempotency Constraints

-- 1. Extend scan_jobs table with report integrity columns
ALTER TABLE scan_jobs
    ADD COLUMN IF NOT EXISTS report_checksum VARCHAR(64),
    ADD COLUMN IF NOT EXISTS schema_version VARCHAR(20);

-- 2. Extend scan_findings table with CWE, CVSS score, and remediation details
ALTER TABLE scan_findings
    ADD COLUMN IF NOT EXISTS cwe VARCHAR(100),
    ADD COLUMN IF NOT EXISTS cvss_score DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS remediation TEXT;

-- 3. Create index on report_checksum for idempotent report lookup
CREATE INDEX IF NOT EXISTS idx_scan_jobs_report_checksum
    ON scan_jobs(report_checksum);

-- 4. Create unique constraint / index on (scan_job_id, fingerprint) to prevent duplicate findings
CREATE UNIQUE INDEX IF NOT EXISTS uk_scan_findings_job_fingerprint
    ON scan_findings(scan_job_id, fingerprint);

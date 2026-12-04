-- V18: Continuous Security Feedback, Merge-Aware Lifecycle & Post-Merge Verification

-- 1. Extend pull_request_records with merge_commit_sha and merged_by
ALTER TABLE pull_request_records
    ADD COLUMN IF NOT EXISTS merge_commit_sha VARCHAR(64),
    ADD COLUMN IF NOT EXISTS merged_by VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_pr_records_merge_commit
    ON pull_request_records(merge_commit_sha);

-- 2. Create post_merge_verification_jobs table
CREATE TABLE IF NOT EXISTS post_merge_verification_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL,
    delivery_id UUID NOT NULL,
    pr_record_id UUID NOT NULL,
    qube_id UUID NOT NULL,
    scan_job_id UUID,
    baseline_scan_id UUID,
    merge_commit_sha VARCHAR(64) NOT NULL,
    base_commit_sha VARCHAR(64) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    outcome VARCHAR(50),
    comparison_summary_json TEXT,
    resolved_finding_id UUID,
    failure_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_post_merge_jobs_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_post_merge_jobs_delivery
        FOREIGN KEY (delivery_id)
            REFERENCES remediation_deliveries(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_post_merge_jobs_pr_record
        FOREIGN KEY (pr_record_id)
            REFERENCES pull_request_records(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_post_merge_jobs_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_post_merge_jobs_scan_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE SET NULL,

    CONSTRAINT fk_post_merge_jobs_baseline_scan
        FOREIGN KEY (baseline_scan_id)
            REFERENCES scan_jobs(id)
            ON DELETE SET NULL,

    CONSTRAINT fk_post_merge_jobs_resolved_finding
        FOREIGN KEY (resolved_finding_id)
            REFERENCES scan_findings(id)
            ON DELETE SET NULL,

    CONSTRAINT uk_post_merge_jobs_candidate_commit
        UNIQUE (candidate_id, merge_commit_sha)
);

CREATE INDEX IF NOT EXISTS idx_post_merge_jobs_candidate
    ON post_merge_verification_jobs(candidate_id);

CREATE INDEX IF NOT EXISTS idx_post_merge_jobs_scan_job
    ON post_merge_verification_jobs(scan_job_id);

CREATE INDEX IF NOT EXISTS idx_post_merge_jobs_merge_sha
    ON post_merge_verification_jobs(merge_commit_sha);

CREATE INDEX IF NOT EXISTS idx_post_merge_jobs_status
    ON post_merge_verification_jobs(status);

CREATE INDEX IF NOT EXISTS idx_post_merge_jobs_outcome
    ON post_merge_verification_jobs(outcome);


-- 3. Create remediation_regressions table
CREATE TABLE IF NOT EXISTS remediation_regressions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL,
    post_merge_job_id UUID NOT NULL,
    finding_id UUID,
    rule_id VARCHAR(255) NOT NULL,
    file_path VARCHAR(1000) NOT NULL,
    severity VARCHAR(50) NOT NULL,
    title VARCHAR(500) NOT NULL,
    description TEXT,
    merge_commit_sha VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_regressions_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_regressions_post_merge_job
        FOREIGN KEY (post_merge_job_id)
            REFERENCES post_merge_verification_jobs(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_regressions_finding
        FOREIGN KEY (finding_id)
            REFERENCES scan_findings(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_regressions_candidate
    ON remediation_regressions(candidate_id);

CREATE INDEX IF NOT EXISTS idx_regressions_post_merge_job
    ON remediation_regressions(post_merge_job_id);

CREATE INDEX IF NOT EXISTS idx_regressions_rule_file
    ON remediation_regressions(rule_id, file_path);


-- 4. Create scan_schedules table for continuous security scanning
CREATE TABLE IF NOT EXISTS scan_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qube_id UUID NOT NULL UNIQUE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    cron_expression VARCHAR(100) NOT NULL DEFAULT '0 0 * * * ?',
    target_branch VARCHAR(255) NOT NULL DEFAULT 'main',
    last_run_at TIMESTAMP WITH TIME ZONE,
    next_run_at TIMESTAMP WITH TIME ZONE,
    last_scan_job_id UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_scan_schedules_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_scan_schedules_last_scan
        FOREIGN KEY (last_scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_scan_schedules_qube
    ON scan_schedules(qube_id);

CREATE INDEX IF NOT EXISTS idx_scan_schedules_enabled_next_run
    ON scan_schedules(enabled, next_run_at);

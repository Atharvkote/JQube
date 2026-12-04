-- V16: Evidence-Gated Security Remediation and Independent Patch Verification

-- 1. Create remediation_revisions table for immutable candidate patch snapshots
CREATE TABLE IF NOT EXISTS remediation_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL,
    revision_number INT NOT NULL,
    scan_job_id UUID NOT NULL,
    finding_id UUID,
    qube_id UUID NOT NULL,
    base_commit_sha VARCHAR(64) NOT NULL,
    candidate_snapshot_id VARCHAR(64) NOT NULL,
    file_path VARCHAR(1000) NOT NULL,
    patch_hash VARCHAR(64) NOT NULL,
    original_code TEXT,
    patched_code TEXT,
    unified_diff TEXT NOT NULL,
    rationale TEXT,
    agent_model VARCHAR(100),
    agent_version VARCHAR(50),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID,

    CONSTRAINT fk_remediation_revisions_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_revisions_scan_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_revisions_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_revisions_finding
        FOREIGN KEY (finding_id)
            REFERENCES scan_findings(id)
            ON DELETE SET NULL,

    CONSTRAINT uk_remediation_revisions_candidate_num
        UNIQUE (candidate_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_remediation_revisions_patch_hash
    ON remediation_revisions(patch_hash);

CREATE INDEX IF NOT EXISTS idx_remediation_revisions_candidate
    ON remediation_revisions(candidate_id, created_at);


-- 2. Create verification_runs table for independent verification execution attempts
CREATE TABLE IF NOT EXISTS verification_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL,
    revision_id UUID NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    policy_decision VARCHAR(30) NOT NULL DEFAULT 'BLOCKED',
    policy_decision_reason TEXT,
    policy_version VARCHAR(20) NOT NULL DEFAULT '1.0.0',
    base_commit_sha VARCHAR(64) NOT NULL,
    candidate_snapshot_id VARCHAR(64) NOT NULL,
    patch_hash VARCHAR(64) NOT NULL,
    evidence_checksum VARCHAR(64),
    verification_engine_version VARCHAR(20) NOT NULL DEFAULT '1.0.0',
    started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    duration_ms BIGINT,
    failure_reason TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_verification_runs_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_verification_runs_revision
        FOREIGN KEY (revision_id)
            REFERENCES remediation_revisions(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_verification_runs_candidate
    ON verification_runs(candidate_id, created_at);

CREATE INDEX IF NOT EXISTS idx_verification_runs_revision
    ON verification_runs(revision_id);


-- 3. Create verification_evidence table for individual verifiable check records
CREATE TABLE IF NOT EXISTS verification_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    verification_run_id UUID NOT NULL,
    check_type VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL,
    tool_name VARCHAR(50) NOT NULL,
    tool_version VARCHAR(50),
    command TEXT,
    exit_code INT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    duration_ms BIGINT,
    result_summary_json TEXT,
    output_excerpt TEXT,
    artifact_reference VARCHAR(500),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_verification_evidence_run
        FOREIGN KEY (verification_run_id)
            REFERENCES verification_runs(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_verification_evidence_run_type
    ON verification_evidence(verification_run_id, check_type);

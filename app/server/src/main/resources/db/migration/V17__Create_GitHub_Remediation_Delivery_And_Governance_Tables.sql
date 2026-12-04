-- V17: Production-Grade GitHub Remediation Delivery, Webhook Replay Protection & CI Integration

-- 1. Create remediation_deliveries table
CREATE TABLE IF NOT EXISTS remediation_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL,
    revision_id UUID,
    verification_run_id UUID,
    qube_id UUID NOT NULL,
    repository_owner VARCHAR(255) NOT NULL,
    repository_name VARCHAR(255) NOT NULL,
    base_branch VARCHAR(255) NOT NULL,
    base_commit_sha VARCHAR(64) NOT NULL,
    branch_name VARCHAR(255) NOT NULL,
    commit_sha VARCHAR(64),
    patch_hash VARCHAR(64) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    delivery_error TEXT,
    delivered_by_user_id UUID,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_remediation_deliveries_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_deliveries_revision
        FOREIGN KEY (revision_id)
            REFERENCES remediation_revisions(id)
            ON DELETE SET NULL,

    CONSTRAINT fk_remediation_deliveries_run
        FOREIGN KEY (verification_run_id)
            REFERENCES verification_runs(id)
            ON DELETE SET NULL,

    CONSTRAINT fk_remediation_deliveries_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_deliveries_user
        FOREIGN KEY (delivered_by_user_id)
            REFERENCES users(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_remediation_deliveries_candidate
    ON remediation_deliveries(candidate_id);

CREATE INDEX IF NOT EXISTS idx_remediation_deliveries_qube
    ON remediation_deliveries(qube_id);

CREATE INDEX IF NOT EXISTS idx_remediation_deliveries_branch
    ON remediation_deliveries(branch_name);

CREATE INDEX IF NOT EXISTS idx_remediation_deliveries_status
    ON remediation_deliveries(status);


-- 2. Create pull_request_records table
CREATE TABLE IF NOT EXISTS pull_request_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_id UUID NOT NULL UNIQUE,
    candidate_id UUID NOT NULL,
    github_repository_id BIGINT,
    repository_owner VARCHAR(255) NOT NULL,
    repository_name VARCHAR(255) NOT NULL,
    pull_request_number INT NOT NULL,
    pull_request_url VARCHAR(1000) NOT NULL,
    head_sha VARCHAR(64) NOT NULL,
    base_sha VARCHAR(64) NOT NULL,
    state VARCHAR(50) NOT NULL DEFAULT 'OPEN',
    ci_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    ci_summary TEXT,
    is_stale BOOLEAN NOT NULL DEFAULT FALSE,
    merged_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_pr_records_delivery
        FOREIGN KEY (delivery_id)
            REFERENCES remediation_deliveries(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_pr_records_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE CASCADE,

    CONSTRAINT uk_pr_records_repo_number
        UNIQUE (repository_owner, repository_name, pull_request_number)
);

CREATE INDEX IF NOT EXISTS idx_pr_records_head_sha
    ON pull_request_records(head_sha);

CREATE INDEX IF NOT EXISTS idx_pr_records_candidate
    ON pull_request_records(candidate_id);

CREATE INDEX IF NOT EXISTS idx_pr_records_state_ci
    ON pull_request_records(state, ci_status);


-- 3. Create github_webhook_deliveries table for replay protection and idempotency
CREATE TABLE IF NOT EXISTS github_webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_guid VARCHAR(100) NOT NULL UNIQUE,
    event_type VARCHAR(50) NOT NULL,
    repository_full_name VARCHAR(255),
    payload_hash VARCHAR(64) NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processing_status VARCHAR(50) NOT NULL DEFAULT 'PROCESSED',
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_webhook_delivery_guid
    ON github_webhook_deliveries(delivery_guid);

CREATE INDEX IF NOT EXISTS idx_webhook_event_type
    ON github_webhook_deliveries(event_type);


-- 4. Extend remediation_audit_logs with revision and decision audit fields
ALTER TABLE remediation_audit_logs 
    ADD COLUMN IF NOT EXISTS revision_id UUID REFERENCES remediation_revisions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS actor_username VARCHAR(100),
    ADD COLUMN IF NOT EXISTS decision VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_remediation_audit_revision
    ON remediation_audit_logs(revision_id);

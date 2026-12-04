-- V19: Create Remediation Campaigns Aggregate and Repository-Centric Tables

-- 1. Create remediation_campaigns table
CREATE TABLE IF NOT EXISTS remediation_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qube_id UUID NOT NULL,
    campaign_name VARCHAR(255) NOT NULL,
    repository_owner VARCHAR(255) NOT NULL,
    repository_name VARCHAR(255) NOT NULL,
    base_commit_sha VARCHAR(64) NOT NULL,
    target_branch VARCHAR(255) NOT NULL,
    remediation_branch VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'DRAFT',
    policy_decision VARCHAR(50) DEFAULT 'PENDING',
    failure_reason TEXT,
    total_findings INT NOT NULL DEFAULT 0,
    successful_findings INT NOT NULL DEFAULT 0,
    failed_findings INT NOT NULL DEFAULT 0,
    unresolved_findings INT NOT NULL DEFAULT 0,
    unified_patch TEXT,
    patch_set_hash VARCHAR(64),
    pull_request_number INT,
    pull_request_url VARCHAR(1000),
    created_by UUID,
    approved_by UUID,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT fk_remediation_campaigns_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_remediation_campaigns_qube
    ON remediation_campaigns(qube_id);
CREATE INDEX IF NOT EXISTS idx_remediation_campaigns_status
    ON remediation_campaigns(status);
CREATE INDEX IF NOT EXISTS idx_remediation_campaigns_repo
    ON remediation_campaigns(repository_owner, repository_name);

-- 2. Create remediation_campaign_findings table
CREATE TABLE IF NOT EXISTS remediation_campaign_findings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL,
    finding_id UUID NOT NULL,
    candidate_id UUID,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    verification_result VARCHAR(50),
    failure_reason TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_remediation_campaign_findings_campaign
        FOREIGN KEY (campaign_id)
            REFERENCES remediation_campaigns(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_campaign_findings_finding
        FOREIGN KEY (finding_id)
            REFERENCES scan_findings(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_campaign_findings_candidate
        FOREIGN KEY (candidate_id)
            REFERENCES remediation_candidates(id)
            ON DELETE SET NULL,

    CONSTRAINT uk_remediation_campaign_finding
        UNIQUE (campaign_id, finding_id)
);

CREATE INDEX IF NOT EXISTS idx_remediation_campaign_findings_campaign
    ON remediation_campaign_findings(campaign_id);
CREATE INDEX IF NOT EXISTS idx_remediation_campaign_findings_finding
    ON remediation_campaign_findings(finding_id);

-- 3. Create remediation_campaign_changes table for atomic multi-file patches
CREATE TABLE IF NOT EXISTS remediation_campaign_changes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL,
    file_path VARCHAR(1000) NOT NULL,
    change_type VARCHAR(50) NOT NULL DEFAULT 'MODIFY',
    original_content_hash VARCHAR(64),
    new_content_hash VARCHAR(64),
    unified_diff TEXT NOT NULL,
    patch_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_remediation_campaign_changes_campaign
        FOREIGN KEY (campaign_id)
            REFERENCES remediation_campaigns(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_remediation_campaign_changes_campaign
    ON remediation_campaign_changes(campaign_id);

-- 4. Create remediation_campaign_jobs table for tracking stage executions
CREATE TABLE IF NOT EXISTS remediation_campaign_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL,
    job_id UUID NOT NULL,
    stage VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'QUEUED',
    attempt_number INT NOT NULL DEFAULT 1,
    error_details TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_remediation_campaign_jobs_campaign
        FOREIGN KEY (campaign_id)
            REFERENCES remediation_campaigns(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_remediation_campaign_jobs_campaign
    ON remediation_campaign_jobs(campaign_id);

-- 5. Create remediation_campaign_evidence table for Evidence Gate audit
CREATE TABLE IF NOT EXISTS remediation_campaign_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL,
    verification_run_id UUID,
    evidence_type VARCHAR(50) NOT NULL,
    evidence_reference VARCHAR(1000),
    checksum VARCHAR(64),
    verification_status VARCHAR(50) NOT NULL DEFAULT 'PASSED',
    notes TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_remediation_campaign_evidence_campaign
        FOREIGN KEY (campaign_id)
            REFERENCES remediation_campaigns(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_remediation_campaign_evidence_verification_run
        FOREIGN KEY (verification_run_id)
            REFERENCES verification_runs(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_remediation_campaign_evidence_campaign
    ON remediation_campaign_evidence(campaign_id);

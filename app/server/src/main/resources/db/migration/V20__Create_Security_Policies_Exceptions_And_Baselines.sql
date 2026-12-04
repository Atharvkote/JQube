-- V20: Create Security Policies, Policy Exceptions, Verification Baselines and Audit Events

-- 1. Create security_policies table for configurable verification gates
CREATE TABLE IF NOT EXISTS security_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qube_id UUID,
    policy_name VARCHAR(255) NOT NULL,
    policy_version VARCHAR(50) NOT NULL DEFAULT '1.0.0',
    min_severity_gate VARCHAR(50) NOT NULL DEFAULT 'HIGH',
    require_build BOOLEAN NOT NULL DEFAULT true,
    require_unit_tests BOOLEAN NOT NULL DEFAULT true,
    require_rescan BOOLEAN NOT NULL DEFAULT true,
    require_human_review BOOLEAN NOT NULL DEFAULT true,
    evidence_expiry_days INT NOT NULL DEFAULT 30,
    allow_missing_build BOOLEAN NOT NULL DEFAULT false,
    allow_missing_tests BOOLEAN NOT NULL DEFAULT false,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_security_policies_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_security_policies_qube
    ON security_policies(qube_id);
CREATE INDEX IF NOT EXISTS idx_security_policies_active
    ON security_policies(active);

-- 2. Create policy_exceptions table for auditable false positives and accepted risk
CREATE TABLE IF NOT EXISTS policy_exceptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qube_id UUID NOT NULL,
    finding_id UUID NOT NULL,
    policy_id UUID,
    exception_type VARCHAR(50) NOT NULL DEFAULT 'ACCEPTED_RISK',
    reason TEXT NOT NULL,
    justification TEXT,
    approved_by UUID NOT NULL,
    approved_by_username VARCHAR(255),
    expires_at TIMESTAMP,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_policy_exceptions_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_policy_exceptions_finding
        FOREIGN KEY (finding_id)
            REFERENCES scan_findings(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_policy_exceptions_policy
        FOREIGN KEY (policy_id)
            REFERENCES security_policies(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_policy_exceptions_qube
    ON policy_exceptions(qube_id);
CREATE INDEX IF NOT EXISTS idx_policy_exceptions_finding
    ON policy_exceptions(finding_id);
CREATE INDEX IF NOT EXISTS idx_policy_exceptions_status
    ON policy_exceptions(status);
CREATE INDEX IF NOT EXISTS idx_policy_exceptions_expires
    ON policy_exceptions(expires_at);

-- 3. Create verification_baselines table for deterministic regression and diff tracking
CREATE TABLE IF NOT EXISTS verification_baselines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qube_id UUID NOT NULL,
    branch VARCHAR(255) NOT NULL,
    commit_sha VARCHAR(64) NOT NULL,
    scan_job_id UUID,
    total_findings INT NOT NULL DEFAULT 0,
    baseline_fingerprint VARCHAR(64) NOT NULL,
    findings_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_verification_baselines_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE,

    CONSTRAINT fk_verification_baselines_scan_job
        FOREIGN KEY (scan_job_id)
            REFERENCES scan_jobs(id)
            ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_verification_baselines_qube_branch
    ON verification_baselines(qube_id, branch);
CREATE INDEX IF NOT EXISTS idx_verification_baselines_commit
    ON verification_baselines(commit_sha);

-- 4. Create verification_audit_events table for immutable governance audit history
CREATE TABLE IF NOT EXISTS verification_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qube_id UUID NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id UUID NOT NULL,
    action VARCHAR(50) NOT NULL,
    actor_id UUID,
    actor_username VARCHAR(255),
    previous_state VARCHAR(50),
    new_state VARCHAR(50),
    details_json TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_verification_audit_qube
        FOREIGN KEY (qube_id)
            REFERENCES qubes(id)
            ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_verification_audit_qube
    ON verification_audit_events(qube_id, created_at);
CREATE INDEX IF NOT EXISTS idx_verification_audit_target
    ON verification_audit_events(target_type, target_id);

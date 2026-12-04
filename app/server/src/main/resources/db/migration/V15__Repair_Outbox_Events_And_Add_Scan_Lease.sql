-- V15: Repair Outbox Events for Distributed Reliability and Add Distributed Execution Lease to Scan Jobs

-- 1. Extend outbox_events with distributed claim and retry columns
ALTER TABLE outbox_events
    ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS lock_owner VARCHAR(100),
    ADD COLUMN IF NOT EXISTS lock_expires_at TIMESTAMP;

-- 2. Indexes for concurrent outbox claiming and retry polling
CREATE INDEX IF NOT EXISTS idx_outbox_events_claim_retry
    ON outbox_events(status, next_attempt_at, created_at);

CREATE INDEX IF NOT EXISTS idx_outbox_events_lock
    ON outbox_events(status, lock_expires_at);

-- 3. Extend scan_jobs with distributed worker lease tracking
ALTER TABLE scan_jobs
    ADD COLUMN IF NOT EXISTS worker_id VARCHAR(100),
    ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 3;

-- 4. Index for recovery of expired worker leases
CREATE INDEX IF NOT EXISTS idx_scan_jobs_lease_recovery
    ON scan_jobs(status, lease_expires_at);

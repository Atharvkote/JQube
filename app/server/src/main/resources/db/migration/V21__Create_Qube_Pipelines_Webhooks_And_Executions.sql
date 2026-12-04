-- =========================================================================================
-- Flyway Migration: V21__Create_Qube_Pipelines_Webhooks_And_Executions.sql
-- Description: Establishes enterprise CI/CD pipeline definitions, configurable stages,
--              encrypted secrets, webhook registrations, and isolated execution records.
-- =========================================================================================

-- 1. Qube Pipelines (Core Definition)
CREATE TABLE IF NOT EXISTS qube_pipelines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qube_id UUID NOT NULL REFERENCES qubes(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    repository_provider VARCHAR(50) NOT NULL DEFAULT 'GITHUB',
    repository_full_name VARCHAR(255) NOT NULL,
    branch VARCHAR(255) NOT NULL DEFAULT 'main',
    build_tool VARCHAR(50) NOT NULL DEFAULT 'MAVEN',
    build_command VARCHAR(1000),
    test_command VARCHAR(1000),
    working_directory VARCHAR(255) DEFAULT '.',
    timeout_seconds INTEGER NOT NULL DEFAULT 600,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_qube_pipeline_name UNIQUE (qube_id, name)
);

CREATE INDEX IF NOT EXISTS idx_qube_pipelines_qube_id ON qube_pipelines(qube_id);
CREATE INDEX IF NOT EXISTS idx_qube_pipelines_repo ON qube_pipelines(repository_full_name);

-- 2. Pipeline Stages (Configurable Build & Security Steps)
CREATE TABLE IF NOT EXISTS pipeline_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES qube_pipelines(id) ON DELETE CASCADE,
    stage_type VARCHAR(50) NOT NULL,
    stage_name VARCHAR(100) NOT NULL,
    stage_order INTEGER NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    command_override VARCHAR(1000),
    config_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pipeline_stage_order UNIQUE (pipeline_id, stage_order)
);

CREATE INDEX IF NOT EXISTS idx_pipeline_stages_pipeline_id ON pipeline_stages(pipeline_id);

-- 3. Pipeline Secrets (Encrypted at Rest)
CREATE TABLE IF NOT EXISTS pipeline_secrets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES qube_pipelines(id) ON DELETE CASCADE,
    secret_key VARCHAR(100) NOT NULL,
    encrypted_value TEXT NOT NULL,
    is_masked BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pipeline_secret_key UNIQUE (pipeline_id, secret_key)
);

CREATE INDEX IF NOT EXISTS idx_pipeline_secrets_pipeline_id ON pipeline_secrets(pipeline_id);

-- 4. Pipeline Triggers (Event Subscriptions & Filters)
CREATE TABLE IF NOT EXISTS pipeline_triggers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES qube_pipelines(id) ON DELETE CASCADE,
    trigger_type VARCHAR(50) NOT NULL,
    branch_filter VARCHAR(255),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pipeline_triggers_pipeline_id ON pipeline_triggers(pipeline_id);

-- 5. Webhook Registrations (Provider Webhook Binding & HMAC Secrets)
CREATE TABLE IF NOT EXISTS webhook_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES qube_pipelines(id) ON DELETE CASCADE,
    repository_provider VARCHAR(50) NOT NULL DEFAULT 'GITHUB',
    repository_full_name VARCHAR(255) NOT NULL,
    external_webhook_id VARCHAR(100),
    webhook_url VARCHAR(500) NOT NULL,
    webhook_secret VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    subscribed_events VARCHAR(255) NOT NULL DEFAULT 'push,pull_request',
    last_delivery_at TIMESTAMP WITH TIME ZONE,
    last_delivery_status VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_webhook_reg_pipeline ON webhook_registrations(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_webhook_reg_repo ON webhook_registrations(repository_full_name);

-- 6. Pipeline Executions (Orchestrated Job Runs)
CREATE TABLE IF NOT EXISTS pipeline_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES qube_pipelines(id) ON DELETE CASCADE,
    qube_id UUID NOT NULL REFERENCES qubes(id) ON DELETE CASCADE,
    execution_number BIGINT NOT NULL,
    trigger_type VARCHAR(50) NOT NULL DEFAULT 'MANUAL',
    commit_sha VARCHAR(64) NOT NULL,
    branch VARCHAR(255) NOT NULL,
    triggered_by VARCHAR(100),
    status VARCHAR(50) NOT NULL DEFAULT 'QUEUED',
    policy_decision VARCHAR(50),
    evidence_gate_passed BOOLEAN,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_ms BIGINT,
    summary_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pipeline_execution_number UNIQUE (pipeline_id, execution_number)
);

CREATE INDEX IF NOT EXISTS idx_pipeline_exec_pipeline ON pipeline_executions(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_exec_qube ON pipeline_executions(qube_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_exec_status ON pipeline_executions(status);

-- 7. Pipeline Stage Executions (Step-Level Tracing & Logs)
CREATE TABLE IF NOT EXISTS pipeline_stage_executions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    execution_id UUID NOT NULL REFERENCES pipeline_executions(id) ON DELETE CASCADE,
    stage_id UUID REFERENCES pipeline_stages(id) ON DELETE SET NULL,
    stage_type VARCHAR(50) NOT NULL,
    stage_name VARCHAR(100) NOT NULL,
    stage_order INTEGER NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'QUEUED',
    exit_code INTEGER,
    logs TEXT,
    artifact_references TEXT,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_ms BIGINT,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pipeline_stage_exec_exec ON pipeline_stage_executions(execution_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage_exec_status ON pipeline_stage_executions(status);

-- 8. Pipeline Artifacts (Build & Scan Output Files)
CREATE TABLE IF NOT EXISTS pipeline_artifacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    execution_id UUID NOT NULL REFERENCES pipeline_executions(id) ON DELETE CASCADE,
    stage_execution_id UUID REFERENCES pipeline_stage_executions(id) ON DELETE SET NULL,
    artifact_name VARCHAR(255) NOT NULL,
    artifact_type VARCHAR(100) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size_bytes BIGINT,
    checksum_sha256 VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pipeline_artifacts_exec ON pipeline_artifacts(execution_id);

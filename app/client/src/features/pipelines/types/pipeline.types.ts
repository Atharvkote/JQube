// JQube — Pipeline Domain Types (TS)

import React from 'react';

export type StageStatus =
  | 'SUCCESS'
  | 'RUNNING'
  | 'FAILED'
  | 'PENDING'
  | 'QUEUED'
  | 'SKIPPED'
  | 'CANCELLED'
  | 'AWAITING_APPROVAL';

export type PipelineStageType =
  | 'CHECKOUT'
  | 'DEPENDENCY_INSTALL'
  | 'BUILD'
  | 'UNIT_TESTS'
  | 'SAST'
  | 'SCA'
  | 'SECRET_SCAN'
  | 'CONTAINER_SCAN'
  | 'DAST'
  | 'POLICY_EVALUATION'
  | 'EVIDENCE_GATE';

export type RepositoryProvider = 'GITHUB' | 'GITLAB' | 'BITBUCKET' | 'SELF_HOSTED';
export type BuildTool = 'MAVEN' | 'GRADLE' | 'NPM' | 'PNPM' | 'YARN' | 'PYTHON' | 'GO' | 'CARGO' | 'DOTNET' | 'DOCKER';
export type PipelineTriggerType = 'MANUAL' | 'PUSH' | 'PULL_REQUEST' | 'SCHEDULED';
export type WebhookStatus = 'ACTIVE' | 'FAILED' | 'DISABLED' | 'PENDING' | 'REQUIRES_REAUTHENTICATION';

export interface PipelineStageConfig {
  id?: string;
  stageType: PipelineStageType;
  stageName: string;
  stageOrder: number;
  isEnabled: boolean;
  isMandatory: boolean;
  commandOverride?: string;
  configJson?: string;
}

export interface PipelineSecretConfig {
  id?: string;
  secretKey: string;
  secretValue?: string;
  isMasked?: boolean;
}

export interface PipelineTriggerConfig {
  id?: string;
  triggerType: PipelineTriggerType;
  branchFilter?: string;
  isEnabled: boolean;
}

export interface WebhookRegistrationModel {
  id: string;
  pipelineId: string;
  repositoryProvider: RepositoryProvider;
  repositoryFullName: string;
  externalWebhookId?: string;
  webhookUrl: string;
  status: WebhookStatus;
  subscribedEvents: string;
  lastDeliveryAt?: string;
  lastDeliveryStatus?: string;
}

export interface QubePipelineModel {
  id: string;
  qubeId: string;
  name: string;
  description?: string;
  repositoryProvider: RepositoryProvider;
  repositoryFullName: string;
  branch: string;
  buildTool: BuildTool;
  buildCommand?: string;
  testCommand?: string;
  workingDirectory?: string;
  timeoutSeconds: number;
  isActive: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  stages: PipelineStageConfig[];
  secrets: PipelineSecretConfig[];
  triggers: PipelineTriggerConfig[];
  webhook?: WebhookRegistrationModel;
}

export interface PipelineStageExecutionModel {
  id: string;
  stageId?: string;
  stageType: PipelineStageType;
  stageName: string;
  stageOrder: number;
  status: StageStatus;
  exitCode?: number;
  logs?: string;
  artifactReferences?: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  errorMessage?: string;
}

export interface PipelineExecutionModel {
  id: string;
  pipelineId: string;
  pipelineName: string;
  qubeId: string;
  executionNumber: number;
  triggerType: string;
  commitSha: string;
  branch: string;
  triggeredBy: string;
  status: StageStatus;
  policyDecision?: string;
  evidenceGatePassed?: boolean;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  summaryJson?: string;
  scanJobId?: string;
  createdAt: string;
  stageExecutions: PipelineStageExecutionModel[];
}

export interface CreatePipelineFormData {
  qubeId: string;
  name: string;
  description?: string;
  repositoryProvider: RepositoryProvider;
  repositoryFullName: string;
  branch: string;
  buildTool: BuildTool;
  buildCommand?: string;
  testCommand?: string;
  workingDirectory?: string;
  timeoutSeconds?: number;
  stages?: PipelineStageConfig[];
  secrets?: PipelineSecretConfig[];
  triggers?: PipelineTriggerConfig[];
  registerWebhook?: boolean;
}

// Legacy UI graph view mapping interfaces
export interface PipelineStep {
  id: string;
  name: string;
  service: string;
  status: StageStatus;
  duration: string;
  exitCode: number;
  logs: string[];
  description: string;
  toolTag?: string;
}

export interface ParallelBranch {
  id: string;
  name: string;
  subname: string;
  status: StageStatus;
  duration: string;
  meta: string;
  icon: React.ElementType;
  steps: PipelineStep[];
}

export interface PipelineStageDef {
  id: string;
  stageNumber: string;
  name: string;
  subname: string;
  status: StageStatus;
  duration: string;
  meta: string;
  icon: React.ElementType;
  isParallel?: boolean;
  parallelBranches?: ParallelBranch[];
  steps?: PipelineStep[];
}

export interface CurrentNodeInfo {
  title: string;
  subtitle: string;
  status: StageStatus;
  duration: string;
  steps: PipelineStep[];
  toolTag?: string;
}

export interface PipelineCatalogItem {
  id: string;
  runId: string;
  runIdShort: string;
  name: string;
  qubeId: string;
  branch: string;
  commit: string;
  timeAgo: string;
  duration: string;
  status: StageStatus;
  branchType?: string;
  findingsCount?: number;
  totalFindings?: number;
  criticalCount?: number;
  weather?: string;
  testsPassed?: number;
  testsTotal?: number;
}

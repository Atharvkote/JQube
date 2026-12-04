// JQube — Pipeline Service Client (TS)

import { api } from '@/core/api/api-client';
import {
  QubePipelineModel,
  PipelineExecutionModel,
  CreatePipelineFormData,
  WebhookRegistrationModel,
} from '../types/pipeline.types';

export const pipelineService = {
  async createPipeline(data: CreatePipelineFormData): Promise<QubePipelineModel> {
    const res = await api.post('/pipelines', data);
    return res.data?.data || res.data;
  },

  async updatePipeline(id: string, data: CreatePipelineFormData): Promise<QubePipelineModel> {
    const res = await api.put(`/pipelines/${id}`, data);
    return res.data?.data || res.data;
  },

  async getPipeline(id: string): Promise<QubePipelineModel> {
    const res = await api.get(`/pipelines/${id}`);
    return res.data?.data || res.data;
  },

  async getPipelines(qubeId?: string, page = 0, size = 50): Promise<{ content: QubePipelineModel[]; totalElements: number }> {
    const params: Record<string, any> = { page, size };
    if (qubeId) params.qubeId = qubeId;
    const res = await api.get('/pipelines', { params });
    return res.data?.data || res.data;
  },

  async getPipelinesByQube(qubeId: string, page = 0, size = 20): Promise<{ content: QubePipelineModel[]; totalElements: number }> {
    const res = await api.get('/pipelines', { params: { qubeId, page, size } });
    return res.data?.data || res.data;
  },

  async deletePipeline(id: string): Promise<void> {
    await api.delete(`/pipelines/${id}`);
  },

  async triggerExecution(pipelineId: string, req?: { commitSha?: string; branch?: string; triggerType?: string }): Promise<PipelineExecutionModel> {
    const res = await api.post(`/pipelines/${pipelineId}/trigger`, req || {});
    return res.data?.data || res.data;
  },

  async getExecutions(pipelineId: string, page = 0, size = 20): Promise<{ content: PipelineExecutionModel[]; totalElements: number }> {
    const res = await api.get(`/pipelines/${pipelineId}/executions`, { params: { page, size } });
    return res.data?.data || res.data;
  },

  async getExecution(executionId: string): Promise<PipelineExecutionModel> {
    const res = await api.get(`/pipelines/executions/${executionId}`);
    return res.data?.data || res.data;
  },

  async cancelExecution(executionId: string): Promise<PipelineExecutionModel> {
    const res = await api.post(`/pipelines/executions/${executionId}/cancel`);
    return res.data?.data || res.data;
  },

  async deleteExecution(executionId: string, pipelineId?: string): Promise<void> {
    const url = pipelineId
      ? `/pipelines/${pipelineId}/executions/${executionId}`
      : `/pipelines/executions/${executionId}`;
    await api.delete(url);
  },

  async registerWebhook(pipelineId: string, callbackBaseUrl?: string): Promise<WebhookRegistrationModel> {
    const res = await api.post(`/pipelines/${pipelineId}/webhook`, null, { params: { callbackBaseUrl } });
    return res.data?.data || res.data;
  },

  async getWebhookStatus(pipelineId: string): Promise<WebhookRegistrationModel> {
    const res = await api.get(`/pipelines/${pipelineId}/webhook`);
    return res.data?.data || res.data;
  },

  async unregisterWebhook(pipelineId: string): Promise<void> {
    await api.delete(`/pipelines/${pipelineId}/webhook`);
  },

  async getRepositoryIntelligence(params: { qubeId?: string; workspacePath?: string; targetFilePath?: string; userPreference?: string }): Promise<any> {
    const res = await api.get('/repositories/intelligence', { params });
    return res.data?.data || res.data;
  },
};

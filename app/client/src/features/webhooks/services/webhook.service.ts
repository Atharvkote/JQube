import { api } from '@/core/api/api-client';

export interface WebhookDelivery {
  id: string;
  deliveryGuid: string;
  eventType: string;
  repositoryFullName: string;
  payloadHash: string;
  processedAt: string;
  processingStatus: string;
  errorMessage?: string;
  createdAt: string;
}

export interface WebhookDeliveryPage {
  content: WebhookDelivery[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export const webhookService = {
  getDeliveries: async (params?: {
    eventType?: string;
    repositoryFullName?: string;
    page?: number;
    size?: number;
  }): Promise<WebhookDeliveryPage> => {
    const res = await api.get('/webhooks/github/deliveries', { params });
    return res.data?.data || { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 };
  },

  getDelivery: async (id: string): Promise<WebhookDelivery> => {
    const res = await api.get(`/webhooks/github/deliveries/${id}`);
    return res.data?.data;
  },

  retryDelivery: async (id: string): Promise<WebhookDelivery> => {
    const res = await api.post(`/webhooks/github/deliveries/${id}/retry`);
    return res.data?.data;
  },
};

import { apiClient } from './api';
import type { ApiResponse } from '@/types/auth';

export interface AIQuickLink {
  label: string;
  path: string;
}

export interface AIChatMessage {
  _id?: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: 'ai' | 'deterministic-fallback' | 'user';
  links?: AIQuickLink[];
  createdAt?: string;
}

export interface AIChatPayload {
  reply?: string;
  mode?: 'ai' | 'deterministic-fallback';
  activeMode?: 'ai' | 'deterministic-fallback';
  links?: AIQuickLink[];
  messages: AIChatMessage[];
  suggestions: string[];
}

export const aiService = {
  async sendMessage(message: string): Promise<AIChatPayload> {
    const { data } = await apiClient.post<ApiResponse<AIChatPayload>>('/ai/chat', { message });
    return data.data;
  },

  async getHistory(): Promise<AIChatPayload> {
    const { data } = await apiClient.get<ApiResponse<AIChatPayload>>('/ai/history');
    return data.data;
  },

  async clearHistory(): Promise<AIChatPayload> {
    const { data } = await apiClient.delete<ApiResponse<AIChatPayload>>('/ai/history');
    return data.data;
  },
};

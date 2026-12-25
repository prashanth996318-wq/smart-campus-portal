import { apiClient } from './api';
import type { ApiResponse } from '@/types/auth';

export type NotificationCategory =
  | 'attendance'
  | 'academic_alert'
  | 'exam'
  | 'timetable'
  | 'fee'
  | 'event'
  | 'complaint'
  | 'notice'
  | 'system';

export type NotificationSeverity = 'present' | 'absent' | 'late' | 'excused' | 'info' | 'warning';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface NotificationPreferences {
  attendance: boolean;
  academic: boolean;
  timetable: boolean;
  fees: boolean;
  notices: boolean;
  events: boolean;
  complaints: boolean;
}

export interface NotificationItem {
  _id: string;
  recipient: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  priority?: NotificationPriority;
  eventKey: string;
  title: string;
  message: string;
  link: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface NotificationListResponse {
  success: boolean;
  data: NotificationItem[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const notificationService = {
  async list(params?: {
    page?: number;
    limit?: number;
    category?: NotificationCategory;
    priority?: NotificationPriority;
    isRead?: 'true' | 'false';
    search?: string;
  }): Promise<NotificationListResponse> {
    const { data } = await apiClient.get<NotificationListResponse>('/notifications', { params });
    return data;
  },

  async getUnreadCount(): Promise<number> {
    const { data } = await apiClient.get<ApiResponse<{ unreadCount: number }>>(
      '/notifications/unread-count'
    );
    return data.data.unreadCount;
  },

  async markAsRead(id: string): Promise<{ data: NotificationItem; unreadCount: number }> {
    const { data } = await apiClient.patch<{
      success: boolean;
      data: NotificationItem;
      unreadCount: number;
    }>(`/notifications/${id}/read`);
    return { data: data.data, unreadCount: data.unreadCount };
  },

  async markAllAsRead(): Promise<void> {
    await apiClient.patch('/notifications/read-all');
  },

  async remove(id: string): Promise<{ unreadCount: number }> {
    const { data } = await apiClient.delete<ApiResponse<{ deletedId: string; unreadCount: number }>>(
      `/notifications/${id}`
    );
    return { unreadCount: data.data.unreadCount };
  },

  async getPreferences(): Promise<NotificationPreferences> {
    const { data } = await apiClient.get<ApiResponse<NotificationPreferences>>(
      '/notifications/preferences'
    );
    return data.data;
  },

  async updatePreferences(
    payload: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const { data } = await apiClient.patch<ApiResponse<NotificationPreferences>>(
      '/notifications/preferences',
      payload
    );
    return data.data;
  },

  async syncReminders(): Promise<{ created: number; unreadCount: number }> {
    const { data } = await apiClient.post<ApiResponse<{ created: number; unreadCount: number }>>(
      '/notifications/reminders/sync'
    );
    return data.data;
  },
};

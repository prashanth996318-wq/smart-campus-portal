import { apiClient } from './api';
import type { ApiResponse } from '@/types/auth';

export interface QrSessionRecord {
  _id: string;
  sessionCode: string;
  course: { _id: string; code: string; name: string; semester?: number };
  faculty: string;
  date: string;
  section: string;
  sessionLabel: string;
  status: 'active' | 'closed' | 'expired';
  durationMinutes: number;
  rotationIntervalSeconds: number;
  allowCodeFallback: boolean;
  startedAt: string;
  expiresAt: string;
  tokenVersion: number;
  totalCheckIns?: number;
}

export interface QrCheckInItem {
  _id: string;
  student: { _id: string; name: string; email: string };
  method: 'qr_camera' | 'session_code';
  checkedInAt: string;
}

export interface StartSessionResponse {
  session: QrSessionRecord;
  course: { _id: string; code: string; name: string };
  qrToken: string;
  tokenExpiresAt: string;
  checkIns: QrCheckInItem[];
  totalCheckIns: number;
}

export const qrAttendanceService = {
  async startSession(payload: {
    course: string;
    date?: string;
    section?: string;
    sessionLabel?: string;
    durationMinutes?: number;
    rotationIntervalSeconds?: number;
    allowCodeFallback?: boolean;
  }): Promise<StartSessionResponse> {
    const { data } = await apiClient.post<ApiResponse<StartSessionResponse>>(
      '/attendance/qr/sessions',
      payload
    );
    return data.data;
  },

  async listSessions(): Promise<QrSessionRecord[]> {
    const { data } = await apiClient.get<ApiResponse<QrSessionRecord[]>>('/attendance/qr/sessions');
    return data.data;
  },

  async getSessionDetails(id: string): Promise<StartSessionResponse> {
    const { data } = await apiClient.get<ApiResponse<StartSessionResponse>>(
      `/attendance/qr/sessions/${id}`
    );
    return data.data;
  },

  async rotateToken(id: string): Promise<{
    sessionId: string;
    tokenVersion: number;
    qrToken: string;
    tokenExpiresAt: string;
    expiresAt: string;
  }> {
    const { data } = await apiClient.post<ApiResponse<any>>(
      `/attendance/qr/sessions/${id}/rotate`
    );
    return data.data;
  },

  async closeSession(id: string): Promise<QrSessionRecord> {
    const { data } = await apiClient.patch<ApiResponse<QrSessionRecord>>(
      `/attendance/qr/sessions/${id}/close`
    );
    return data.data;
  },

  async scanCheckIn(payload: { qrToken?: string; sessionCode?: string }) {
    const { data } = await apiClient.post<ApiResponse<any>>('/attendance/qr/scan', payload);
    return data;
  },
};

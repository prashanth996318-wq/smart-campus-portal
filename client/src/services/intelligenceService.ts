import { apiClient } from './api';
import type { ApiResponse } from '@/types/auth';

export interface RecoveryResult {
  attended: number;
  total: number;
  targetPercent: number;
  currentPercentage: number;
  meetsTarget: boolean;
  achievable: boolean;
  classesNeeded: number | null;
  canBufferAbsences: number;
  remainingScheduledClasses: number | null;
  maxPossiblePercentage: number | null;
  status: string;
  explanation: string;
}

export interface AcademicConfigData {
  minimumAttendancePercent: number;
  moderateRiskAttendancePercent: number;
  highRiskAttendancePercent: number;
  moderateRiskExamPercent: number;
  highRiskExamPercent: number;
  significantDropPercent: number;
  warningCooldownHours: number;
  countLateAsAttended: boolean;
  countExcusedAsAttended: boolean;
  institutionTimezone: string;
}

export const intelligenceService = {
  async getStudentIntelligence() {
    const { data } = await apiClient.get<ApiResponse<any>>('/intelligence/me');
    return data.data;
  },

  async runCalculator(payload: {
    attended: number;
    total: number;
    targetPercent: number;
    remainingScheduledClasses?: number | null;
  }): Promise<RecoveryResult> {
    const { data } = await apiClient.post<ApiResponse<RecoveryResult>>(
      '/intelligence/calculator',
      payload
    );
    return data.data;
  },

  async getFacultyIntelligence(courseId?: string) {
    const { data } = await apiClient.get<ApiResponse<any>>('/intelligence/faculty', {
      params: courseId ? { course: courseId } : undefined,
    });
    return data.data;
  },

  async getAdminIntelligence(params?: { search?: string; page?: number; limit?: number }) {
    const { data } = await apiClient.get<ApiResponse<any>>('/intelligence/admin', { params });
    return data.data;
  },

  async updateConfig(payload: Partial<AcademicConfigData>): Promise<AcademicConfigData> {
    const { data } = await apiClient.patch<ApiResponse<AcademicConfigData>>(
      '/intelligence/config',
      payload
    );
    return data.data;
  },

  async createNote(payload: {
    student: string;
    course?: string | null;
    note: string;
    status?: 'open' | 'reviewed' | 'resolved';
  }) {
    const { data } = await apiClient.post<ApiResponse<any>>('/intelligence/notes', payload);
    return data.data;
  },

  async updateNoteStatus(id: string, status: 'open' | 'reviewed' | 'resolved') {
    const { data } = await apiClient.patch<ApiResponse<any>>(`/intelligence/notes/${id}`, {
      status,
    });
    return data.data;
  },
};

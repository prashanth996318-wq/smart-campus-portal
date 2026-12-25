import { apiClient } from './api';
import type { ApiResponse } from '@/types/auth';

export type CertificateCategory =
  | 'bonafide'
  | 'participation'
  | 'achievement'
  | 'course_completion'
  | 'internship'
  | 'custom';

export interface DigitalIdentityItem {
  _id: string;
  student: any;
  cardNumber: string;
  verificationId: string;
  version: number;
  status: 'active' | 'expired' | 'revoked' | 'superseded';
  issuedAt: string;
  expiresAt: string;
  revocationReason?: string;
  snapshot: {
    institutionName: string;
    studentName: string;
    registrationNo: string;
    departmentName: string;
    departmentCode: string;
    programme: string;
    semester: number;
    section: string;
    academicYear: string;
    avatarUrl?: string;
    isDemo: boolean;
  };
}

export const credentialService = {
  async getMyDigitalId(): Promise<DigitalIdentityItem | null> {
    const { data } = await apiClient.get<ApiResponse<DigitalIdentityItem | null>>('/digital-ids/me');
    return data.data;
  },

  async listDigitalIds(params?: { search?: string; status?: string; page?: number; limit?: number }) {
    const { data } = await apiClient.get<any>('/digital-ids', { params });
    return data;
  },

  async issueDigitalId(payload: {
    student: string;
    programme?: string;
    academicYear?: string;
    expiresAt?: string;
  }): Promise<DigitalIdentityItem> {
    const { data } = await apiClient.post<ApiResponse<DigitalIdentityItem>>('/digital-ids', payload);
    return data.data;
  },

  async reissueDigitalId(id: string, payload?: { programme?: string; academicYear?: string }) {
    const { data } = await apiClient.post<ApiResponse<DigitalIdentityItem>>(
      `/digital-ids/${id}/reissue`,
      payload || {}
    );
    return data.data;
  },

  async revokeDigitalId(id: string, reason: string) {
    const { data } = await apiClient.patch<ApiResponse<DigitalIdentityItem>>(
      `/digital-ids/${id}/revoke`,
      { reason }
    );
    return data.data;
  },

  async downloadDigitalIdPdf(id: string, filename: string) {
    const res = await apiClient.get(`/digital-ids/${id}/pdf`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async listCertificateRequests(params?: { status?: string; page?: number; limit?: number }) {
    const { data } = await apiClient.get<any>('/certificates/requests', { params });
    return data;
  },

  async submitCertificateRequest(payload: {
    category: CertificateCategory;
    title: string;
    purpose: string;
    achievementDetails?: string;
  }) {
    const { data } = await apiClient.post<ApiResponse<any>>('/certificates/requests', payload);
    return data.data;
  },

  async cancelCertificateRequest(id: string) {
    const { data } = await apiClient.patch<ApiResponse<any>>(`/certificates/requests/${id}/cancel`);
    return data.data;
  },

  async recommendCertificate(payload: {
    student: string;
    category: CertificateCategory;
    title: string;
    purpose: string;
    achievementDetails: string;
  }) {
    const { data } = await apiClient.post<ApiResponse<any>>('/certificates/recommendations', payload);
    return data.data;
  },

  async reviewCertificateRequest(
    id: string,
    payload: { status: 'under_review' | 'approved' | 'rejected'; rejectionReason?: string }
  ) {
    const { data } = await apiClient.patch<ApiResponse<any>>(
      `/certificates/requests/${id}/review`,
      payload
    );
    return data.data;
  },

  async issueCertificate(id: string, payload?: { description?: string; expiresAt?: string | null }) {
    const { data } = await apiClient.post<ApiResponse<any>>(
      `/certificates/requests/${id}/issue`,
      payload || {}
    );
    return data.data;
  },

  async listIssuedCertificates() {
    const { data } = await apiClient.get<any>('/certificates/issued');
    return data;
  },

  async revokeIssuedCertificate(id: string, reason: string) {
    const { data } = await apiClient.patch<ApiResponse<any>>(`/certificates/issued/${id}/revoke`, {
      reason,
    });
    return data.data;
  },

  async downloadCertificatePdf(id: string, filename: string) {
    const res = await apiClient.get(`/certificates/issued/${id}/pdf`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async verifyPublic(type: 'student-id' | 'certificate', verificationId: string) {
    const { data } = await apiClient.get<ApiResponse<any>>(`/verify/${type}/${verificationId}`);
    return data.data;
  },
};

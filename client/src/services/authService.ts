import { apiClient } from './api';
import type {
  ApiResponse,
  AuthPayload,
  HealthStatus,
  LoginCredentials,
  MePayload,
  RegisterStudentPayload,
} from '@/types/auth';

export const authService = {
  async login(credentials: LoginCredentials): Promise<ApiResponse<AuthPayload>> {
    const { data } = await apiClient.post<ApiResponse<AuthPayload>>('/auth/login', credentials);
    return data;
  },

  async registerStudent(payload: RegisterStudentPayload): Promise<ApiResponse<AuthPayload>> {
    // Public registration is strictly student-only; never transmit a role field.
    const cleanBody: RegisterStudentPayload = {
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      ...(payload.semester ? { semester: payload.semester } : {}),
      ...(payload.section?.trim() ? { section: payload.section.trim().toUpperCase() } : {}),
      ...(payload.batchYear ? { batchYear: payload.batchYear } : {}),
      ...(payload.phone?.trim() ? { phone: payload.phone.trim() } : {}),
      ...(payload.rollNumber?.trim() ? { rollNumber: payload.rollNumber.trim().toUpperCase() } : {}),
      ...(payload.enrollmentNo?.trim()
        ? { enrollmentNo: payload.enrollmentNo.trim().toUpperCase() }
        : {}),
    };
    const { data } = await apiClient.post<ApiResponse<AuthPayload>>('/auth/register', cleanBody);
    return data;
  },

  async getMe(): Promise<ApiResponse<MePayload>> {
    const { data } = await apiClient.get<ApiResponse<MePayload>>('/auth/me');
    return data;
  },

  async logout(refreshToken?: string | null): Promise<void> {
    await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
  },

  async healthCheck(): Promise<HealthStatus> {
    const { data } = await apiClient.get<HealthStatus>('/health');
    return data;
  },
};

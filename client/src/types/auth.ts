export type UserRole = 'admin' | 'faculty' | 'student';

export interface DepartmentRef {
  _id: string;
  name: string;
  code: string;
  building?: string;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  isActive: boolean;
  lastLogin?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentProfile {
  _id: string;
  user: string;
  rollNumber: string;
  enrollmentNo: string;
  department: DepartmentRef | null;
  semester: number;
  section: string;
  batchYear: number;
  phone?: string;
  cgpa?: number;
}

export interface FacultyProfile {
  _id: string;
  user: string;
  employeeId: string;
  department: DepartmentRef | null;
  designation: string;
  specialization?: string;
  phone?: string;
  officeRoom?: string;
}

export type UserProfile = StudentProfile | FacultyProfile | null;

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  errors?: ApiFieldError[];
}

export interface AuthPayload {
  user: User;
  profile: UserProfile;
  accessToken: string;
  refreshToken: string;
}

export interface MePayload {
  user: User;
  profile: UserProfile;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterStudentPayload {
  name: string;
  email: string;
  password: string;
  semester?: number;
  section?: string;
  batchYear?: number;
  phone?: string;
  rollNumber?: string;
  enrollmentNo?: string;
}

export interface HealthStatus {
  success: boolean;
  service: string;
  status: 'healthy' | 'degraded';
  database: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
}

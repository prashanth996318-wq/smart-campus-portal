import { apiClient } from './api';
import type { ApiResponse, User } from '@/types/auth';
import type {
  AdminDashboardData,
  AttendanceRecord,
  AttendanceSummary,
  CampusEvent,
  Complaint,
  Course,
  Department,
  Exam,
  ExamResult,
  FacultyDashboardData,
  FacultyRecord,
  FeeRecord,
  FeeSummary,
  Notice,
  PaginatedResponse,
  StudentDashboardData,
  StudentRecord,
  TimetableSlot,
} from '@/types/campus';

export type QueryParams = Record<string, string | number | boolean | undefined>;

export const campusService = {
  // Dashboards
  getAdminDashboard: async () =>
    (await apiClient.get<ApiResponse<AdminDashboardData>>('/dashboard/admin')).data.data,
  getFacultyDashboard: async () =>
    (await apiClient.get<ApiResponse<FacultyDashboardData>>('/dashboard/faculty')).data.data,
  getStudentDashboard: async () =>
    (await apiClient.get<ApiResponse<StudentDashboardData>>('/dashboard/student')).data.data,

  // Departments
  listDepartments: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<Department>>('/departments', { params })).data,
  createDepartment: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<Department>>('/departments', payload)).data,
  updateDepartment: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.patch<ApiResponse<Department>>(`/departments/${id}`, payload)).data,
  deleteDepartment: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/departments/${id}`)).data,

  // Courses
  listCourses: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<Course>>('/courses', { params })).data,
  createCourse: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<Course>>('/courses', payload)).data,
  updateCourse: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.patch<ApiResponse<Course>>(`/courses/${id}`, payload)).data,
  deleteCourse: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/courses/${id}`)).data,

  // Students
  listStudents: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<StudentRecord>>('/students', { params })).data,
  createStudent: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<StudentRecord>>('/students', payload)).data,
  updateStudent: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.patch<ApiResponse<StudentRecord>>(`/students/${id}`, payload)).data,
  deleteStudent: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/students/${id}`)).data,

  // Faculty
  listFaculty: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<FacultyRecord>>('/faculty', { params })).data,
  createFaculty: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<FacultyRecord>>('/faculty', payload)).data,
  deleteFaculty: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/faculty/${id}`)).data,

  // Attendance
  listAttendance: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<AttendanceRecord>>('/attendance', { params })).data,
  getAttendanceReport: async (params?: QueryParams) =>
    (
      await apiClient.get<ApiResponse<{ summary: AttendanceSummary; breakdown: unknown[] }>>(
        '/attendance/report',
        { params }
      )
    ).data.data,
  markAttendance: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<AttendanceRecord>>('/attendance', payload)).data,
  updateAttendance: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.patch<ApiResponse<AttendanceRecord>>(`/attendance/${id}`, payload)).data,

  // Timetable
  listTimetable: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<TimetableSlot>>('/timetable', { params })).data,
  getMyTimetable: async () =>
    (
      await apiClient.get<ApiResponse<{ schedule: Record<string, TimetableSlot[]>; slots: TimetableSlot[] }>>(
        '/timetable/my'
      )
    ).data.data,
  createTimetableSlot: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<TimetableSlot>>('/timetable', payload)).data,
  deleteTimetableSlot: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/timetable/${id}`)).data,

  // Exams & Results
  listExams: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<Exam>>('/exams', { params })).data,
  createExam: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<Exam>>('/exams', payload)).data,
  publishExam: async (id: string) =>
    (await apiClient.patch<ApiResponse<unknown>>(`/exams/${id}/publish`)).data,
  deleteExam: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/exams/${id}`)).data,
  getMyResults: async () =>
    (
      await apiClient.get<
        ApiResponse<{
          summary: { totalExams: number; passedCount: number; failedCount: number; averagePercentage: number };
          results: ExamResult[];
        }>
      >('/exams/results/my')
    ).data.data,
  getExamResults: async (examId: string) =>
    (await apiClient.get<ApiResponse<ExamResult[]>>(`/exams/${examId}/results`)).data.data,
  addExamResult: async (examId: string, payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<ExamResult>>(`/exams/${examId}/results`, payload)).data,

  // Fees
  listFees: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<FeeRecord>>('/fees', { params })).data,
  getFeeSummary: async () =>
    (await apiClient.get<ApiResponse<FeeSummary>>('/fees/summary')).data.data,
  createFee: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<FeeRecord>>('/fees', payload)).data,
  recordFeePayment: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<FeeRecord>>(`/fees/${id}/payments`, payload)).data,
  deleteFee: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/fees/${id}`)).data,

  // Notices
  listNotices: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<Notice>>('/notices', { params })).data,
  createNotice: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<Notice>>('/notices', payload)).data,
  publishNotice: async (id: string) =>
    (await apiClient.patch<ApiResponse<Notice>>(`/notices/${id}/publish`)).data,
  deleteNotice: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/notices/${id}`)).data,

  // Events
  listEvents: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<CampusEvent>>('/events', { params })).data,
  createEvent: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<CampusEvent>>('/events', payload)).data,
  publishEvent: async (id: string) =>
    (await apiClient.patch<ApiResponse<CampusEvent>>(`/events/${id}/publish`)).data,
  rsvpEvent: async (id: string) =>
    (await apiClient.post<ApiResponse<CampusEvent>>(`/events/${id}/rsvp`)).data,
  cancelEventRsvp: async (id: string) =>
    (await apiClient.delete<ApiResponse<CampusEvent>>(`/events/${id}/rsvp`)).data,
  deleteEvent: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/events/${id}`)).data,

  // Complaints
  listComplaints: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<Complaint>>('/complaints', { params })).data,
  createComplaint: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<Complaint>>('/complaints', payload)).data,
  updateComplaintStatus: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.patch<ApiResponse<Complaint>>(`/complaints/${id}/status`, payload)).data,
  deleteComplaint: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/complaints/${id}`)).data,

  // Users & Roles
  listUsers: async (params?: QueryParams) =>
    (await apiClient.get<PaginatedResponse<User>>('/users', { params })).data,
  createUser: async (payload: Record<string, unknown>) =>
    (await apiClient.post<ApiResponse<User>>('/users', payload)).data,
  updateUser: async (id: string, payload: Record<string, unknown>) =>
    (await apiClient.patch<ApiResponse<User>>(`/users/${id}`, payload)).data,
  deleteUser: async (id: string) =>
    (await apiClient.delete<ApiResponse<null>>(`/users/${id}`)).data,

  // Profile
  updateMe: async (payload: Record<string, unknown>) =>
    (await apiClient.patch<ApiResponse<unknown>>('/auth/me', payload)).data,
  changePassword: async (payload: { currentPassword: string; newPassword: string }) =>
    (await apiClient.patch<ApiResponse<unknown>>('/auth/change-password', payload)).data,
};

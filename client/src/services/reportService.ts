import { apiClient } from '@/services/api';

export type ReportType =
  | 'overview'
  | 'attendance'
  | 'academics'
  | 'fees'
  | 'faculty'
  | 'complaints'
  | 'credentials'
  | 'my-progress';

export interface ReportFilters {
  startDate?: string;
  endDate?: string;
  department?: string;
  course?: string;
  semester?: number | string;
  academicYear?: number | string;
  section?: string;
  exam?: string;
  paymentStatus?: string;
  reportCategory?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  targetPercent?: number;
  remainingClasses?: number | string;
}

export interface ReportFilterOptions {
  departments: Array<{ _id: string; name: string; code: string }>;
  courses: Array<{ _id: string; code: string; name: string; department: string; semester: number }>;
  semesters: number[];
  sections: string[];
  academicYears: number[];
  exams: Array<{ _id: string; title: string; course: string; semester: number; date: string }>;
}

const cleanParams = (filters: ReportFilters) => {
  const out: Record<string, string | number> = {};
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = v;
    }
  });
  return out;
};

export function normalizeReportPayload<T = any>(expectedType: ReportType, raw: unknown): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Malformed report response received from the server.');
  }
  const obj = raw as Record<string, any>;
  if (obj.reportType && obj.reportType !== expectedType) {
    throw new Error(`Unexpected report type "${String(obj.reportType)}" received for "${expectedType}".`);
  }
  const charts = obj.charts && typeof obj.charts === 'object' ? obj.charts : {};
  return {
    ...obj,
    reportType: obj.reportType || expectedType,
    summary: obj.summary && typeof obj.summary === 'object' ? obj.summary : {},
    charts: {
      ...charts,
      daily: Array.isArray(charts.daily) ? charts.daily : [],
      weekly: Array.isArray(charts.weekly) ? charts.weekly : [],
      monthly: Array.isArray(charts.monthly) ? charts.monthly : [],
      byCourse: Array.isArray(charts.byCourse) ? charts.byCourse : [],
      byDepartment: Array.isArray(charts.byDepartment) ? charts.byDepartment : [],
      gradeDistribution: Array.isArray(charts.gradeDistribution) ? charts.gradeDistribution : [],
      monthlyCollections: Array.isArray(charts.monthlyCollections) ? charts.monthlyCollections : [],
      monthlyAttendance: Array.isArray(charts.monthlyAttendance) ? charts.monthlyAttendance : [],
    },
    items: Array.isArray(obj.items) ? obj.items : [],
    publishedResults: Array.isArray(obj.publishedResults) ? obj.publishedResults : [],
  } as T;
}

export const reportService = {
  async getFilterOptions(): Promise<ReportFilterOptions> {
    const res = await apiClient.get<{ success: boolean; data: ReportFilterOptions }>('/reports/filters');
    const raw = res.data?.data;
    if (!raw || typeof raw !== 'object') {
      return { departments: [], courses: [], semesters: [], sections: [], academicYears: [], exams: [] };
    }
    return {
      departments: Array.isArray(raw.departments) ? raw.departments : [],
      courses: Array.isArray(raw.courses) ? raw.courses : [],
      semesters: Array.isArray(raw.semesters) ? raw.semesters : [],
      sections: Array.isArray(raw.sections) ? raw.sections : [],
      academicYears: Array.isArray(raw.academicYears) ? raw.academicYears : [],
      exams: Array.isArray(raw.exams) ? raw.exams : [],
    };
  },

  async fetchReport<T = any>(type: ReportType, filters: ReportFilters = {}): Promise<T> {
    const res = await apiClient.get<{ success: boolean; data: T }>(`/reports/${type}`, {
      params: cleanParams(filters),
    });
    if (!res.data || res.data.success !== true || !res.data.data) {
      throw new Error('Invalid API response envelope from reports endpoint.');
    }
    return normalizeReportPayload<T>(type, res.data.data);
  },

  async downloadExport(
    type: ReportType,
    format: 'pdf' | 'csv',
    filters: ReportFilters = {}
  ): Promise<{ filename: string; size: number }> {
    const res = await apiClient.get(`/reports/${type}/export/${format}`, {
      params: cleanParams(filters),
      responseType: 'blob',
    });
    const disposition = res.headers['content-disposition'] || '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename =
      match?.[1] || `smart-campus-${type}-report-${new Date().toISOString().slice(0, 10)}.${format}`;

    const blob = new Blob([res.data], {
      type: format === 'pdf' ? 'application/pdf' : 'text/csv;charset=utf-8;',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return { filename, size: blob.size };
  },
};

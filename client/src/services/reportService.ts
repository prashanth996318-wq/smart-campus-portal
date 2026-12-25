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

export const reportService = {
  async getFilterOptions(): Promise<ReportFilterOptions> {
    const res = await apiClient.get<{ success: boolean; data: ReportFilterOptions }>('/reports/filters');
    return res.data.data;
  },

  async fetchReport<T = any>(type: ReportType, filters: ReportFilters = {}): Promise<T> {
    const res = await apiClient.get<{ success: boolean; data: T }>(`/reports/${type}`, {
      params: cleanParams(filters),
    });
    return res.data.data;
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

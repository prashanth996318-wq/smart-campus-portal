import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BadgeCheck,
  BarChart3,
  BookOpen,
  Calculator,
  CheckSquare,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Filter,
  MessageSquareWarning,
  Printer,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { ErrorBanner, StatCard, StatusBadge } from '@/components/ui/PortalUI';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import {
  reportService,
  type ReportFilterOptions,
  type ReportFilters,
  type ReportType,
} from '@/services/reportService';
import { extractApiErrorMessage } from '@/utils/validation';

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'rgba(7, 17, 39, 0.96)',
  border: '1px solid rgba(34, 211, 238, 0.4)',
  borderRadius: '12px',
  color: '#f1f5f9',
  fontSize: '12px',
  boxShadow: '0 12px 32px rgba(2, 6, 23, 0.7)',
};

const PIE_COLORS = ['#22d3ee', '#38bdf8', '#a855f7', '#34d399', '#f59e0b', '#fb7185'];

const formatInr = (val: number | undefined | null) =>
  `INR ${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface TabDef {
  id: ReportType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_TABS: TabDef[] = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'attendance', label: 'Attendance', icon: CheckSquare },
  { id: 'academics', label: 'Academics', icon: Award },
  { id: 'fees', label: 'Financials', icon: CreditCard },
  { id: 'faculty', label: 'Faculty', icon: Users },
  { id: 'complaints', label: 'Complaints', icon: MessageSquareWarning },
  { id: 'credentials', label: 'Credentials', icon: BadgeCheck },
];

const FACULTY_TABS: TabDef[] = [
  { id: 'attendance', label: 'Course Attendance', icon: CheckSquare },
  { id: 'academics', label: 'Exam Performance', icon: Award },
  { id: 'faculty', label: 'My Workload', icon: BookOpen },
];

const STUDENT_TABS: TabDef[] = [
  { id: 'my-progress', label: 'My Progress Statement', icon: Award },
];

export function ReportsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const tabs = useMemo(() => {
    if (user?.role === 'admin') return ADMIN_TABS;
    if (user?.role === 'faculty') return FACULTY_TABS;
    return STUDENT_TABS;
  }, [user?.role]);

  const [activeTab, setActiveTab] = useState<ReportType>(tabs[0].id);
  const [filterOptions, setFilterOptions] = useState<ReportFilterOptions | null>(null);
  const [draftFilters, setDraftFilters] = useState<ReportFilters>({ page: 1, limit: 15, sortOrder: 'desc' });
  const [appliedFilters, setAppliedFilters] = useState<ReportFilters>({ page: 1, limit: 15, sortOrder: 'desc' });
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Student hypothetical planner inputs
  const [plannerTarget, setPlannerTarget] = useState(75);
  const [plannerRemaining, setPlannerRemaining] = useState<string>('');
  const requestSeqRef = useRef(0);

  useEffect(() => {
    setActiveTab(tabs[0].id);
    setData(null);
  }, [tabs]);

  useEffect(() => {
    let mounted = true;
    reportService
      .getFilterOptions()
      .then((opts) => {
        if (mounted) setFilterOptions(opts);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadReport = useCallback(async () => {
    if (!user) return;
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const params: ReportFilters = { ...appliedFilters };
      if (activeTab === 'my-progress') {
        params.targetPercent = plannerTarget;
        if (plannerRemaining !== '') {
          params.remainingClasses = Number(plannerRemaining);
        }
      }
      const res = await reportService.fetchReport(activeTab, params);
      if (seq === requestSeqRef.current) {
        setData(res);
      }
    } catch (err) {
      if (seq === requestSeqRef.current) {
        setData(null);
        setError(extractApiErrorMessage(err, 'Failed to load report data.'));
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [user, activeTab, appliedFilters, plannerTarget, plannerRemaining]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftFilters.startDate && draftFilters.endDate && draftFilters.startDate > draftFilters.endDate) {
      toast.error('Start date cannot be later than end date.');
      return;
    }
    setAppliedFilters({ ...draftFilters, page: 1 });
  };

  const handleResetFilters = () => {
    const clean: ReportFilters = { page: 1, limit: 15, sortOrder: 'desc' };
    setDraftFilters(clean);
    setAppliedFilters(clean);
  };

  const handlePageChange = (newPage: number) => {
    setAppliedFilters((prev) => ({ ...prev, page: newPage }));
  };

  const handleExport = async (format: 'pdf' | 'csv') => {
    setExporting(format);
    try {
      const params: ReportFilters = { ...appliedFilters };
      if (activeTab === 'my-progress') {
        params.targetPercent = plannerTarget;
        if (plannerRemaining !== '') params.remainingClasses = Number(plannerRemaining);
      }
      const { filename } = await reportService.downloadExport(activeTab, format, params);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, `Failed to export ${format.toUpperCase()} report.`));
    } finally {
      setExporting(null);
    }
  };

  const summary = data?.summary || {};
  const pagination = data?.pagination;

  return (
    <AppShell
      title="Reports & Analytics"
      subtitle="Live MongoDB aggregations, interactive charts, and authorized PDF/CSV exports"
    >
      {/* Top Role Navigation & Export Actions */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id !== activeTab) {
                    setData(null);
                    setError(null);
                    setLoading(true);
                    setActiveTab(tab.id);
                    setAppliedFilters((prev) => ({ ...prev, page: 1 }));
                  }
                }}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200 shadow-glow'
                    : 'border-slate-800 bg-navy-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || exporting !== null}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3.5 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            {exporting === 'pdf' ? 'Generating PDF...' : 'Download PDF'}
          </button>
          <button
            type="button"
            disabled={loading || exporting !== null}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/25 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {exporting === 'csv' ? 'Exporting CSV...' : 'Download CSV'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
        </div>
      </div>

      {/* Advanced Filter Panel */}
      <form
        onSubmit={handleApplyFilters}
        className="mb-6 rounded-2xl border border-slate-800/80 bg-navy-900/60 p-4 backdrop-blur-xl print:hidden"
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
            <Filter className="h-3.5 w-3.5" />
            Report Filters
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-cyan-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Start Date</label>
            <input
              type="date"
              value={draftFilters.startDate || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, startDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">End Date</label>
            <input
              type="date"
              value={draftFilters.endDate || ''}
              onChange={(e) => setDraftFilters((f) => ({ ...f, endDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {user?.role !== 'student' && (
            <>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Department</label>
                <select
                  value={draftFilters.department || ''}
                  onChange={(e) => setDraftFilters((f) => ({ ...f, department: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="">All Departments</option>
                  {filterOptions?.departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Semester</label>
                <select
                  value={draftFilters.semester || ''}
                  onChange={(e) => setDraftFilters((f) => ({ ...f, semester: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="">All Semesters</option>
                  {(filterOptions?.semesters || [1, 2, 3, 4, 5, 6, 7, 8]).map((s) => (
                    <option key={s} value={s}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {['attendance', 'academics', 'my-progress'].includes(activeTab) && (
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Course</label>
              <select
                value={draftFilters.course || ''}
                onChange={(e) => setDraftFilters((f) => ({ ...f, course: e.target.value }))}
                className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="">All Courses</option>
                {filterOptions?.courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeTab === 'fees' && (
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Payment Status</label>
              <select
                value={draftFilters.paymentStatus || ''}
                onChange={(e) => setDraftFilters((f) => ({ ...f, paymentStatus: e.target.value }))}
                className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
          )}

          {activeTab === 'academics' && (
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Examination</label>
              <select
                value={draftFilters.exam || ''}
                onChange={(e) => setDraftFilters((f) => ({ ...f, exam: e.target.value }))}
                className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="">All Examinations</option>
                {filterOptions?.exams.map((ex) => (
                  <option key={ex._id} value={ex._id}>
                    {ex.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {user?.role !== 'student' && activeTab !== 'overview' && (
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Search</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Name, Roll, Code..."
                  value={draftFilters.search || ''}
                  onChange={(e) => setDraftFilters((f) => ({ ...f, search: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-obsidian/80 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-glow hover:opacity-95"
            >
              Apply Filters
            </button>
          </div>
        </div>
      </form>

      {error && <ErrorBanner message={error} onRetry={loadReport} />}

      {loading && (!data || data.reportType !== activeTab) ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-navy-900/50" />
          ))}
        </div>
      ) : data && data.reportType === activeTab ? (
        <div className="space-y-6">
          {/* ================================================================ */}
          {/* TAB 1: OVERVIEW (Admin) */}
          {/* ================================================================ */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Active Students" value={summary.totalStudents ?? 0} icon={Users} accent="cyan" />
                <StatCard label="Active Faculty" value={summary.totalFaculty ?? 0} icon={Users} accent="violet" />
                <StatCard
                  label="Overall Attendance"
                  value={summary.overallAttendancePercentage != null ? `${summary.overallAttendancePercentage}%` : 'N/A'}
                  hint={`${summary.attendanceRecords ?? 0} total records`}
                  icon={CheckSquare}
                  accent="emerald"
                />
                <StatCard
                  label="Published Exam Avg"
                  value={summary.averageExamPercentage != null ? `${summary.averageExamPercentage}%` : 'N/A'}
                  hint={`Pass Rate: ${summary.examPassRate != null ? `${summary.examPassRate}%` : 'N/A'}`}
                  icon={Award}
                  accent="amber"
                />
                <StatCard label="Billed Fees" value={formatInr(summary.totalBilledFees)} icon={CreditCard} accent="cyan" />
                <StatCard label="Collected Fees" value={formatInr(summary.totalCollectedFees)} icon={CreditCard} accent="emerald" />
                <StatCard label="Outstanding Fees" value={formatInr(summary.outstandingFees)} icon={CreditCard} accent="rose" />
                <StatCard
                  label="Credentials & Complaints"
                  value={`${summary.activeDigitalIds ?? 0} IDs / ${summary.issuedCertificates ?? 0} Certs`}
                  hint={`${summary.pendingComplaints ?? 0} pending complaints`}
                  icon={BadgeCheck}
                  accent="violet"
                />
              </div>
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 2: ATTENDANCE (Admin & Faculty) */}
          {/* ================================================================ */}
          {activeTab === 'attendance' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="Overall Attendance"
                  value={summary.overallPercentage != null ? `${summary.overallPercentage}%` : 'N/A'}
                  hint={`${summary.creditedAttended ?? 0} / ${summary.totalRecords ?? 0} credited`}
                  icon={CheckSquare}
                  accent="cyan"
                />
                <StatCard
                  label="Status Breakdown"
                  value={`${summary.present ?? 0} P / ${summary.absent ?? 0} A`}
                  hint={`Late: ${summary.late ?? 0} | Excused: ${summary.excused ?? 0}`}
                  icon={Users}
                  accent="emerald"
                />
                <StatCard
                  label="Manual vs QR"
                  value={`${summary.manualCount ?? 0} / ${summary.qrCount ?? 0}`}
                  hint="Zero double-counting"
                  icon={BarChart3}
                  accent="violet"
                />
                <StatCard
                  label={`Below ${data.minimumAttendancePercent}%`}
                  value={summary.belowMinimumStudents ?? 0}
                  hint="Students needing attention"
                  icon={MessageSquareWarning}
                  accent="rose"
                />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Monthly Attendance Trend (%)</h3>
                  <div className="h-64 w-full">
                    {data.charts?.monthly?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data.charts.monthly}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="_id" stroke="#94a3b8" fontSize={11} />
                          <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                          <Area type="monotone" dataKey="percentage" name="Attendance %" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No monthly attendance records found.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Course-wise Attendance (%)</h3>
                  <div className="h-64 w-full">
                    {data.charts?.byCourse?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.charts.byCourse}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="courseCode" stroke="#94a3b8" fontSize={11} />
                          <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: 'rgba(34, 211, 238, 0.08)' }} />
                          <Bar dataKey="percentage" name="Attendance %" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No course attendance records found.</p>
                    )}
                  </div>
                </div>
              </div>

              <DataTable
                title="Student-wise Attendance Register"
                columns={['Roll No', 'Student', 'Dept', 'Present', 'Absent', 'Late', 'Excused', 'Total', 'Attendance %']}
                rows={(data.items || []).map((r: any) => [
                  r.rollNumber,
                  r.studentName,
                  r.departmentCode,
                  r.present,
                  r.absent,
                  r.late,
                  r.excused,
                  r.total,
                  <span
                    key={r.studentId}
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                      r.belowMinimum
                        ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                        : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {r.percentage}%
                  </span>,
                ])}
                pagination={pagination}
                onPageChange={handlePageChange}
              />
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 3: ACADEMICS (Admin & Faculty) */}
          {/* ================================================================ */}
          {activeTab === 'academics' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Total Results" value={summary.totalResults ?? 0} hint={`Published: ${summary.publishedCount ?? 0}`} icon={Award} accent="cyan" />
                <StatCard
                  label="Average Score"
                  value={summary.averagePercentage != null ? `${summary.averagePercentage}%` : 'N/A'}
                  icon={BarChart3}
                  accent="violet"
                />
                <StatCard
                  label="Pass Rate"
                  value={summary.passRate != null ? `${summary.passRate}%` : 'N/A'}
                  hint={`Fail Rate: ${summary.failRate != null ? `${summary.failRate}%` : 'N/A'}`}
                  icon={CheckSquare}
                  accent="emerald"
                />
                <StatCard
                  label="High / Low"
                  value={`${summary.highestPercentage ?? 'N/A'}% / ${summary.lowestPercentage ?? 'N/A'}%`}
                  icon={Award}
                  accent="amber"
                />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Subject-wise Average Percentage</h3>
                  <div className="h-64 w-full">
                    {data.charts?.byCourse?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.charts.byCourse}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="courseCode" stroke="#94a3b8" fontSize={11} />
                          <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: 'rgba(168, 85, 247, 0.1)' }} />
                          <Bar dataKey="avgPercentage" name="Avg %" fill="#a855f7" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No exam results found.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Grade Distribution</h3>
                  <div className="h-64 w-full">
                    {data.charts?.gradeDistribution?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.charts.gradeDistribution}
                            dataKey="count"
                            nameKey="grade"
                            cx="50%"
                            cy="50%"
                            innerRadius={52}
                            outerRadius={88}
                            paddingAngle={3}
                          >
                            {data.charts.gradeDistribution.map((_: any, i: number) => (
                              <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No grade distribution available.</p>
                    )}
                  </div>
                </div>
              </div>

              <DataTable
                title="Examination Result Records"
                columns={['Roll No', 'Student', 'Course', 'Examination', 'Marks', 'Normalized %', 'Grade', 'Status']}
                rows={(data.items || []).map((r: any) => [
                  r.rollNumber,
                  r.studentName,
                  r.courseCode,
                  r.examTitle,
                  `${r.marksObtained} / ${r.maxMarks}`,
                  `${r.percentage}%`,
                  r.grade,
                  <span
                    key={`${r.rollNumber}-${r.examTitle}`}
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase ${
                      r.passed
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {r.passed ? 'PASS' : 'FAIL'}
                  </span>,
                ])}
                pagination={pagination}
                onPageChange={handlePageChange}
              />
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 4: FEES (Admin only) */}
          {/* ================================================================ */}
          {activeTab === 'fees' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Total Billed" value={formatInr(summary.totalBilled)} icon={CreditCard} accent="cyan" />
                <StatCard label="Total Collected" value={formatInr(summary.totalCollected)} hint={`Rate: ${summary.collectionRate ?? 0}%`} icon={CreditCard} accent="emerald" />
                <StatCard label="Outstanding" value={formatInr(summary.totalOutstanding)} icon={CreditCard} accent="rose" />
                <StatCard
                  label="Partial / Overdue"
                  value={`${summary.partialCount ?? 0} / ${summary.overdueCount ?? 0}`}
                  hint={`Paid: ${summary.paidCount ?? 0} | Pending: ${summary.pendingCount ?? 0}`}
                  icon={MessageSquareWarning}
                  accent="amber"
                />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Monthly Fee Collections (INR)</h3>
                  <div className="h-64 w-full">
                    {data.charts?.monthlyCollections?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.charts.monthlyCollections}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                          <YAxis stroke="#94a3b8" fontSize={11} />
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: 'rgba(34, 211, 238, 0.08)' }} />
                          <Bar dataKey="collected" name="Collected (INR)" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No fee collection transactions in range.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Department-wise Collections</h3>
                  <div className="h-64 w-full">
                    {data.charts?.byDepartment?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.charts.byDepartment}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="departmentCode" stroke="#94a3b8" fontSize={11} />
                          <YAxis stroke="#94a3b8" fontSize={11} />
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: 'rgba(34, 211, 238, 0.08)' }} />
                          <Legend />
                          <Bar dataKey="totalCollected" name="Collected" fill="#34d399" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="totalOutstanding" name="Outstanding" fill="#fb7185" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No department fee data available.</p>
                    )}
                  </div>
                </div>
              </div>

              <DataTable
                title="Fee Statements"
                columns={['Roll No', 'Student', 'Fee Title', 'Billed', 'Paid', 'Outstanding', 'Status']}
                rows={(data.items || []).map((r: any) => [
                  r.rollNumber,
                  r.studentName,
                  r.title,
                  formatInr(r.totalAmount),
                  formatInr(r.paidAmount),
                  formatInr(r.remainingBalance),
                  <StatusBadge key={r._id} status={r.status} />,
                ])}
                pagination={pagination}
                onPageChange={handlePageChange}
              />
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 5: FACULTY (Admin & Faculty) */}
          {/* ================================================================ */}
          {activeTab === 'faculty' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Faculty Count" value={summary.totalFaculty ?? 0} icon={Users} accent="cyan" />
                <StatCard label="Assigned Courses" value={summary.totalAssignedCourses ?? 0} icon={BookOpen} accent="violet" />
                <StatCard label="Weekly Hours" value={`${summary.totalWeeklyHours ?? 0} hrs`} icon={CheckSquare} accent="emerald" />
                <StatCard label="Attendance Sessions" value={summary.totalRecordedSessions ?? 0} icon={Award} accent="amber" />
              </div>

              <DataTable
                title="Faculty Teaching Workload & Course Performance"
                columns={['Emp ID', 'Faculty', 'Dept', 'Courses', 'Students', 'Weekly Hrs', 'Sessions', 'Avg Course %']}
                rows={(data.items || []).map((r: any) => [
                  r.employeeId,
                  r.facultyName,
                  r.departmentCode,
                  r.assignedCourses,
                  r.assignedStudents,
                  `${r.weeklyTeachingHours}h`,
                  r.recordedSessions,
                  r.avgCoursePerformance != null ? `${r.avgCoursePerformance}%` : 'N/A',
                ])}
                pagination={pagination}
                onPageChange={handlePageChange}
              />
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 6: COMPLAINTS (Admin only) */}
          {/* ================================================================ */}
          {activeTab === 'complaints' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Total Complaints" value={summary.totalComplaints ?? 0} icon={MessageSquareWarning} accent="cyan" />
                <StatCard label="Pending / Active" value={(summary.pending ?? 0) + (summary.inProgress ?? 0)} icon={MessageSquareWarning} accent="amber" />
                <StatCard label="Resolved" value={summary.resolved ?? 0} icon={CheckSquare} accent="emerald" />
                <StatCard
                  label="Avg Resolution Time"
                  value={summary.avgResolutionHours != null ? `${summary.avgResolutionHours} hrs` : 'N/A'}
                  icon={BarChart3}
                  accent="violet"
                />
              </div>

              <DataTable
                title="Complaint Tickets"
                columns={['Ticket No', 'Subject', 'Category', 'Priority', 'Status', 'Resolution (hrs)']}
                rows={(data.items || []).map((r: any) => [
                  r.ticketNo,
                  r.subject,
                  r.category,
                  r.priority,
                  <StatusBadge key={r.ticketNo} status={r.status} />,
                  r.resolutionHours !== null && r.resolutionHours !== undefined ? `${r.resolutionHours}h` : '—',
                ])}
                pagination={pagination}
                onPageChange={handlePageChange}
              />
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 7: CREDENTIALS (Admin only) */}
          {/* ================================================================ */}
          {activeTab === 'credentials' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Active Digital IDs" value={summary.digitalIdsActive ?? 0} hint={`Total Issued: ${summary.digitalIdsTotal ?? 0}`} icon={BadgeCheck} accent="cyan" />
                <StatCard label="Expired / Revoked IDs" value={`${summary.digitalIdsExpired ?? 0} / ${summary.digitalIdsRevoked ?? 0}`} icon={BadgeCheck} accent="rose" />
                <StatCard label="Certificate Requests" value={summary.certificateRequestsTotal ?? 0} hint={`Pending: ${summary.certificateRequestsPending ?? 0}`} icon={Award} accent="amber" />
                <StatCard
                  label="Issued Certificates"
                  value={summary.certificatesIssued ?? 0}
                  hint={`Valid: ${summary.certificatesValid ?? 0} | Revoked: ${summary.certificatesRevoked ?? 0}`}
                  icon={Award}
                  accent="emerald"
                />
              </div>

              <DataTable
                title="Issued Certificates"
                columns={['Certificate No', 'Student', 'Reg No', 'Title', 'Category', 'Status']}
                rows={(data.items || []).map((r: any) => [
                  r.certificateNumber,
                  r.studentName,
                  r.registrationNo,
                  r.title,
                  r.category,
                  <StatusBadge key={r.certificateNumber} status={r.status} />,
                ])}
                pagination={pagination}
                onPageChange={handlePageChange}
              />
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 8: STUDENT PERSONAL PROGRESS (Student only) */}
          {/* ================================================================ */}
          {activeTab === 'my-progress' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  label="My Attendance"
                  value={summary.attendancePercentage != null ? `${summary.attendancePercentage}%` : 'N/A'}
                  hint={`${summary.creditedAttended ?? 0} / ${summary.totalClasses ?? 0} classes`}
                  icon={CheckSquare}
                  accent="cyan"
                />
                <StatCard
                  label="Published Exam Avg"
                  value={summary.averageExamPercentage != null ? `${summary.averageExamPercentage}%` : 'N/A'}
                  hint={`${summary.publishedExamsCount ?? 0} published exam(s)`}
                  icon={Award}
                  accent="violet"
                />
                <StatCard
                  label="Fees Paid / Due"
                  value={formatInr(summary.totalPaidFees)}
                  hint={`Outstanding: ${formatInr(summary.outstandingFees)}`}
                  icon={CreditCard}
                  accent="emerald"
                />
                <StatCard label="Issued Certificates" value={summary.certificatesCount ?? 0} icon={BadgeCheck} accent="amber" />
              </div>

              {/* Hypothetical Attendance Planner */}
              {data.attendancePlanner && (
                <div className="rounded-2xl border border-cyan-500/30 bg-navy-900/70 p-5">
                  <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <Calculator className="h-4 w-4 text-cyan-300" />
                      <h3 className="text-sm font-semibold text-cyan-100">
                        Attendance Planning Calculator (Hypothetical Projection)
                      </h3>
                    </div>
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
                      Hypothetical — Not Official Record
                    </span>
                  </div>

                  <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Target Attendance %</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={plannerTarget}
                        onChange={(e) => setPlannerTarget(Math.min(100, Math.max(1, Number(e.target.value) || 75)))}
                        className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-3 py-1.5 text-xs text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">Remaining Scheduled Classes (Optional)</label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        placeholder="Leave blank if unknown"
                        value={plannerRemaining}
                        onChange={(e) => setPlannerRemaining(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-obsidian/80 px-3 py-1.5 text-xs text-slate-100"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={loadReport}
                        className="w-full rounded-lg border border-cyan-400/40 bg-cyan-400/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25"
                      >
                        Recalculate Projection
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-200">{data.attendancePlanner.explanation}</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Subject-wise Attendance (%)</h3>
                  <div className="h-64 w-full">
                    {data.charts?.byCourse?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.charts.byCourse}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="courseCode" stroke="#94a3b8" fontSize={11} />
                          <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: 'rgba(34, 211, 238, 0.08)' }} />
                          <Bar dataKey="percentage" name="Attendance %" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No subject attendance recorded yet.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
                  <h3 className="mb-4 text-sm font-semibold text-cyan-200">Monthly Attendance Trend</h3>
                  <div className="h-64 w-full">
                    {data.charts?.monthlyAttendance?.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data.charts.monthlyAttendance}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                          <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                          <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                          <Line type="monotone" dataKey="percentage" name="Attendance %" stroke="#a855f7" strokeWidth={2.5} dot={{ r: 4 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="flex h-full items-center justify-center text-xs text-slate-400">No monthly trend available yet.</p>
                    )}
                  </div>
                </div>
              </div>

              <DataTable
                title="Published Examination Results"
                columns={['Course', 'Examination', 'Marks', 'Normalized %', 'Grade', 'Result']}
                rows={(data.publishedResults || []).map((r: any, i: number) => [
                  r.courseCode,
                  r.examTitle,
                  `${r.marksObtained} / ${r.maxMarks}`,
                  `${r.percentage}%`,
                  r.grade,
                  <span
                    key={i}
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase ${
                      r.passed
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {r.passed ? 'PASS' : 'FAIL'}
                  </span>,
                ])}
              />
            </>
          )}
        </div>
      ) : null}
    </AppShell>
  );
}

function DataTable({
  title,
  columns,
  rows,
  pagination,
  onPageChange,
}: {
  title: string;
  columns: string[];
  rows: React.ReactNode[][];
  pagination?: { page: number; totalPages: number; total: number };
  onPageChange?: (p: number) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-navy-900/60 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-cyan-200">{title}</h3>
        {pagination && (
          <span className="text-xs text-slate-400">
            Total: {pagination.total} | Page {pagination.page} of {pagination.totalPages}
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-400">No records matched your current filters.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                {columns.map((col) => (
                  <th key={col} className="pb-2.5 pr-4 font-semibold">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-slate-200">
              {rows.map((cells, idx) => (
                <tr key={idx} className="hover:bg-slate-800/30">
                  {cells.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2.5 pr-4">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.totalPages > 1 && onPageChange && (
        <div className="mt-4 flex items-center justify-end gap-2 print:hidden">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => onPageChange(pagination.page - 1)}
            className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => onPageChange(pagination.page + 1)}
            className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

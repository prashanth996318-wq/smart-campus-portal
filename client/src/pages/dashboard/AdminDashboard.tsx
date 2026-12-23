import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  CheckSquare,
  CreditCard,
  GraduationCap,
  MessageSquareWarning,
  Sparkles,
  Users,
} from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { ErrorBanner, StatCard, StatusBadge } from '@/components/ui/PortalUI';
import { campusService } from '@/services/campusService';
import { extractApiErrorMessage } from '@/utils/validation';
import type { AdminDashboardData } from '@/types/campus';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'rgba(7, 17, 39, 0.96)',
  border: '1px solid rgba(34, 211, 238, 0.4)',
  borderRadius: '12px',
  color: '#f1f5f9',
  fontSize: '12px',
  boxShadow: '0 12px 32px rgba(2, 6, 23, 0.7)',
};

export function AdminDashboard() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await campusService.getAdminDashboard();
      setData(res);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Admin dashboard analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const feeChartData =
    data?.monthlyFeeCollection.map((m) => ({
      label: `${MONTH_NAMES[(m.month - 1) % 12]} '${String(m.year).slice(-2)}`,
      collected: m.collected,
      transactions: m.count,
    })) || [];

  const collectionRate =
    data && data.feeStats.totalBilled > 0
      ? Math.round((data.feeStats.totalCollected / data.feeStats.totalBilled) * 100)
      : 0;

  return (
    <AppShell
      title="Admin Command Center"
      subtitle="Live MongoDB Atlas analytics across academics, finance & student services"
    >
      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-panel h-28 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Students"
              value={data.totals.students}
              hint={`${data.totals.users} total portal accounts`}
              icon={GraduationCap}
              accent="cyan"
            />
            <StatCard
              label="Total Faculty"
              value={data.totals.faculty}
              hint={`${data.totals.departments} active departments`}
              icon={Users}
              accent="blue"
            />
            <StatCard
              label="Active Courses"
              value={data.totals.courses}
              hint={`${data.attendanceStats.attendancePercentage}% campus attendance`}
              icon={BookOpen}
              accent="violet"
            />
            <StatCard
              label="Fee Collected"
              value={`₹${data.feeStats.totalCollected.toLocaleString()}`}
              hint={`₹${data.feeStats.totalPending.toLocaleString()} pending (${collectionRate}%)`}
              icon={CreditCard}
              accent="emerald"
            />
          </div>

          {/* Secondary Status Strip */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">
                  Attendance Overview
                </span>
                <CheckSquare className="h-4 w-4 text-cyan-300" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-white">
                {data.attendanceStats.attendancePercentage}%
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {data.attendanceStats.present} present • {data.attendanceStats.absent} absent •{' '}
                {data.attendanceStats.total} records
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">
                  Complaints Status
                </span>
                <MessageSquareWarning className="h-4 w-4 text-amber-300" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-white">
                {data.complaintStats.total} Tickets
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {data.complaintStats.byStatus.Pending} Pending •{' '}
                {data.complaintStats.byStatus['In Progress']} In Progress •{' '}
                {data.complaintStats.byStatus.Resolved} Resolved
              </p>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">
                  Departments
                </span>
                <Building2 className="h-4 w-4 text-violet-300" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-white">
                {data.totals.departments} Active
              </p>
              <Link
                to="/portal/academics"
                className="mt-1 inline-block text-xs font-semibold text-cyan-300 hover:text-cyan-200"
              >
                Manage Departments & Courses →
              </Link>
            </div>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-panel min-w-0 rounded-2xl p-6">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Students by Department
                  </h2>
                  <p className="text-xs text-slate-400">Real-time enrollment distribution</p>
                </div>
                <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-0.5 font-mono text-[11px] text-cyan-300">
                  {data.totals.students} Enrolled
                </span>
              </div>
              <div className="mt-4 h-64">
                {data.departmentDistribution.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No department enrollment data yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.departmentDistribution} barSize={42}>
                      <defs>
                        <linearGradient id="deptBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.75} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                      <XAxis dataKey="code" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: 'rgba(34, 211, 238, 0.08)' }}
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(value: number) => [`${value} Students`, 'Enrolled']}
                      />
                      <Bar dataKey="students" fill="url(#deptBarGrad)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="glass-panel min-w-0 rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Monthly Fee Collection
                  </h2>
                  <p className="text-xs text-slate-400">
                    ₹{data.feeStats.totalCollected.toLocaleString()} collected of ₹
                    {data.feeStats.totalBilled.toLocaleString()} billed
                  </p>
                </div>
                <span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 font-mono text-[11px] text-violet-200">
                  {collectionRate}% Collected
                </span>
              </div>
              <div className="mt-4 h-64">
                {feeChartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No fee payment transactions recorded yet.
                  </div>
                ) : feeChartData.length === 1 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={feeChartData} barSize={54}>
                      <defs>
                        <linearGradient id="feeBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#a855f7" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#6366f1" stopOpacity={0.7} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                      <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis
                        stroke="#94a3b8"
                        fontSize={12}
                        tickLine={false}
                        tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(168, 85, 247, 0.1)' }}
                        contentStyle={{ ...CHART_TOOLTIP_STYLE, borderColor: 'rgba(168,85,247,0.4)' }}
                        formatter={(value: number) => [`₹${value.toLocaleString()}`, 'Collected']}
                      />
                      <Bar dataKey="collected" fill="url(#feeBarGrad)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={feeChartData}>
                      <defs>
                        <linearGradient id="feeGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#a855f7" stopOpacity={0.55} />
                          <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                      <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis
                        stroke="#94a3b8"
                        fontSize={12}
                        tickLine={false}
                        tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`}
                      />
                      <Tooltip
                        contentStyle={{ ...CHART_TOOLTIP_STYLE, borderColor: 'rgba(168,85,247,0.4)' }}
                        formatter={(value: number) => [`₹${value.toLocaleString()}`, 'Collected']}
                      />
                      <Area
                        type="monotone"
                        dataKey="collected"
                        stroke="#a855f7"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#a855f7', stroke: '#f3e8ff', strokeWidth: 1.5 }}
                        fillOpacity={1}
                        fill="url(#feeGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Upcoming & Recent Feeds */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="glass-panel min-w-0 rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Award className="h-4 w-4 text-cyan-300" />
                  Upcoming Exams
                </h3>
                <Link to="/portal/exams" className="text-xs text-cyan-300">
                  View all
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.upcomingExams.length === 0 ? (
                  <p className="text-xs text-slate-400">No upcoming exams scheduled.</p>
                ) : (
                  data.upcomingExams.map((ex) => (
                    <div
                      key={ex._id}
                      className="rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                    >
                      <p className="font-semibold text-slate-100">{ex.title}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        {ex.course?.code} • {new Date(ex.date).toLocaleDateString()} • {ex.startTime}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="glass-panel min-w-0 rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-violet-300" />
                  Upcoming Events
                </h3>
                <Link to="/portal/events" className="text-xs text-cyan-300">
                  View all
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.upcomingEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">No upcoming events published.</p>
                ) : (
                  data.upcomingEvents.map((ev) => (
                    <div
                      key={ev._id}
                      className="rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                    >
                      <p className="font-semibold text-slate-100">{ev.title}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        {ev.location} • {new Date(ev.date).toLocaleDateString()} • {ev.attendeeCount}/
                        {ev.capacity}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="glass-panel min-w-0 rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Bell className="h-4 w-4 text-amber-300" />
                  Recent Notices
                </h3>
                <Link to="/portal/notices" className="text-xs text-cyan-300">
                  View all
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.recentNotices.length === 0 ? (
                  <p className="text-xs text-slate-400">No notices available.</p>
                ) : (
                  data.recentNotices.map((n) => (
                    <div
                      key={n._id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-100">{n.title}</p>
                        <p className="mt-0.5 text-[11px] capitalize text-slate-400">{n.category}</p>
                      </div>
                      <StatusBadge status={n.priority} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

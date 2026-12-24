import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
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
  CalendarDays,
  CheckSquare,
  CreditCard,
  MessageSquareWarning,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { ErrorBanner, StatCard, StatusBadge } from '@/components/ui/PortalUI';
import { campusService } from '@/services/campusService';
import { extractApiErrorMessage } from '@/utils/validation';
import type { StudentDashboardData } from '@/types/campus';

export function StudentDashboard() {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await campusService.getStudentDashboard();
      setData(res);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Student dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell
      title="Student Command Hub"
      subtitle={
        data?.profile
          ? `${data.profile.rollNumber} • Sem ${data.profile.semester} (${data.profile.section}) • ${
              data.profile.department?.name || 'General'
            }`
          : 'Attendance, timetable, exam results, fees & campus life'
      }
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Attendance"
              value={`${data.attendanceSummary.attendancePercentage}%`}
              hint={`${
                data.attendanceSummary.present +
                data.attendanceSummary.late +
                data.attendanceSummary.excused
              }/${data.attendanceSummary.total} attended${
                data.attendanceSummary.late + data.attendanceSummary.excused > 0
                  ? ` (${data.attendanceSummary.present} present, ${
                      data.attendanceSummary.late + data.attendanceSummary.excused
                    } late/excused)`
                  : ''
              }`}
              icon={CheckSquare}
              accent="cyan"
            />
            <StatCard
              label="Pending Fees"
              value={`₹${data.feeSummary.totalPending.toLocaleString()}`}
              hint={`₹${data.feeSummary.totalCollected.toLocaleString()} paid`}
              icon={CreditCard}
              accent={data.feeSummary.totalPending > 0 ? 'amber' : 'emerald'}
            />
            <StatCard
              label="Result Average"
              value={`${data.averageResultPercentage}%`}
              hint={`${data.recentResults.length} published result(s)`}
              icon={Award}
              accent="violet"
            />
            <StatCard
              label="My Complaints"
              value={data.complaintSummary.total}
              hint={`${data.complaintSummary.byStatus.Pending} pending`}
              icon={MessageSquareWarning}
              accent="blue"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-panel min-w-0 rounded-2xl p-6">
              <h2 className="font-display text-base font-bold text-white">
                Attendance by Course (%)
              </h2>
              <div className="mt-4 h-64">
                {data.attendanceByCourse.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No attendance records available yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.attendanceByCourse} barSize={42}>
                      <defs>
                        <linearGradient id="stuBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.75} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                      <XAxis dataKey="code" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: 'rgba(34, 211, 238, 0.08)' }}
                        contentStyle={{
                          backgroundColor: 'rgba(7, 17, 39, 0.96)',
                          border: '1px solid rgba(34,211,238,0.4)',
                          borderRadius: '12px',
                          color: '#f1f5f9',
                          fontSize: '12px',
                        }}
                        formatter={(value: number) => [`${value}%`, 'Attendance']}
                      />
                      <Bar dataKey="attendancePercentage" fill="url(#stuBarGrad)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <CalendarDays className="h-4 w-4 text-cyan-300" />
                  Weekly Timetable Preview
                </h2>
                <Link to="/portal/timetable" className="text-xs text-cyan-300">
                  Full schedule
                </Link>
              </div>
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {data.myTimetable.length === 0 ? (
                  <p className="text-xs text-slate-400">No timetable slots assigned yet.</p>
                ) : (
                  data.myTimetable.map((slot) => (
                    <div
                      key={slot._id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {slot.course?.code} — {slot.course?.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] capitalize text-slate-400">
                          {slot.dayOfWeek} • {slot.startTime}–{slot.endTime} • Room {slot.room}
                        </p>
                      </div>
                      <StatusBadge status={slot.type} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="glass-panel rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Award className="h-4 w-4 text-violet-300" />
                  Published Results
                </h3>
                <Link to="/portal/exams" className="text-xs text-cyan-300">
                  Details
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.recentResults.length === 0 ? (
                  <p className="text-xs text-slate-400">No published results yet.</p>
                ) : (
                  data.recentResults.map((r) => (
                    <div
                      key={r._id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">{r.exam?.title}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {r.marksObtained}/{r.exam?.maxMarks}
                        </p>
                      </div>
                      <StatusBadge status={r.grade} />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Sparkles className="h-4 w-4 text-cyan-300" />
                  Upcoming Events
                </h3>
                <Link to="/portal/events" className="text-xs text-cyan-300">
                  RSVP
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.upcomingEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">No upcoming events.</p>
                ) : (
                  data.upcomingEvents.map((ev) => (
                    <div
                      key={ev._id}
                      className="rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                    >
                      <p className="font-semibold text-white">{ev.title}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        {ev.location} • {new Date(ev.date).toLocaleDateString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Bell className="h-4 w-4 text-amber-300" />
                  Campus Notices
                </h3>
                <Link to="/portal/notices" className="text-xs text-cyan-300">
                  All notices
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
                      <p className="font-semibold text-white">{n.title}</p>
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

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
  BookOpen,
  CalendarDays,
  CheckSquare,
  GraduationCap,
} from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { ErrorBanner, StatCard, StatusBadge } from '@/components/ui/PortalUI';
import { campusService } from '@/services/campusService';
import { extractApiErrorMessage } from '@/utils/validation';
import type { FacultyDashboardData } from '@/types/campus';

export function FacultyDashboard() {
  const [data, setData] = useState<FacultyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await campusService.getFacultyDashboard();
      setData(res);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load Faculty dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AppShell
      title="Faculty Workspace"
      subtitle={
        data?.profile
          ? `${data.profile.designation} • ${data.profile.department?.name || 'Academic Faculty'}`
          : 'Assigned courses, attendance & academic schedules'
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
              label="Assigned Courses"
              value={data.assignedCourses.length}
              icon={BookOpen}
              accent="cyan"
            />
            <StatCard
              label="Assigned Students"
              value={data.assignedStudentCount}
              icon={GraduationCap}
              accent="blue"
            />
            <StatCard
              label="Avg Attendance"
              value={`${data.attendanceSummary.attendancePercentage}%`}
              hint={`${data.attendanceSummary.total} records marked`}
              icon={CheckSquare}
              accent="emerald"
            />
            <StatCard
              label="Upcoming Exams"
              value={data.upcomingExams.length}
              icon={Award}
              accent="violet"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-panel min-w-0 rounded-2xl p-6">
              <h2 className="font-display text-base font-bold text-white">
                Course Attendance Breakdown (%)
              </h2>
              <div className="mt-4 h-64">
                {data.courseAttendanceBreakdown.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No attendance records marked for your courses yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.courseAttendanceBreakdown} barSize={42}>
                      <defs>
                        <linearGradient id="facBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#6366f1" stopOpacity={0.75} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                      <XAxis dataKey="code" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                        contentStyle={{
                          backgroundColor: 'rgba(7, 17, 39, 0.96)',
                          border: '1px solid rgba(34,211,238,0.4)',
                          borderRadius: '12px',
                          color: '#f1f5f9',
                          fontSize: '12px',
                        }}
                        formatter={(value: number) => [`${value}%`, 'Attendance']}
                      />
                      <Bar dataKey="attendancePercentage" fill="url(#facBarGrad)" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <CalendarDays className="h-4 w-4 text-cyan-300" />
                  Teaching Timetable
                </h2>
                <Link to="/portal/timetable" className="text-xs text-cyan-300">
                  Full schedule
                </Link>
              </div>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {data.upcomingTimetable.length === 0 ? (
                  <p className="text-xs text-slate-400">No timetable slots assigned yet.</p>
                ) : (
                  data.upcomingTimetable.map((slot) => (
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

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="mb-3 font-display text-sm font-bold text-white">Assigned Courses</h3>
              <div className="space-y-2.5">
                {data.assignedCourses.map((c) => (
                  <div
                    key={c._id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {c.code}: {c.name}
                      </p>
                      <p className="mt-0.5 text-slate-400">
                        {c.department?.name} • Sem {c.semester} • {c.credits} Credits
                      </p>
                    </div>
                    <Link
                      to="/portal/attendance"
                      className="rounded-lg border border-cyan-400/35 px-2.5 py-1 text-[11px] text-cyan-300 hover:bg-cyan-400/15"
                    >
                      Attendance
                    </Link>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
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
                {data.recentNotices.map((n) => (
                  <div
                    key={n._id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-navy-950/60 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400 capitalize">{n.category}</p>
                    </div>
                    <StatusBadge status={n.priority} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

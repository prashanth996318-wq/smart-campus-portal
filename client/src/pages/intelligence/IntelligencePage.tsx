import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Calculator,
  ClipboardList,
  Search,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { AppShell } from '@/layouts/AppShell';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import {
  intelligenceService,
  type AcademicConfigData,
  type RecoveryResult,
} from '@/services/intelligenceService';
import { extractApiErrorMessage } from '@/utils/validation';

const PRIORITY_BADGE: Record<string, { label: string; cls: string }> = {
  low: {
    label: 'On Track (Low Priority)',
    cls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  moderate: {
    label: 'Moderate Support',
    cls: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  },
  high: {
    label: 'High Support Priority',
    cls: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
  },
  insufficient_data: {
    label: 'Insufficient Data',
    cls: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  },
};

export function IntelligencePage() {
  const { user } = useAuth();
  const toast = useToast();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Student calculator state
  const [calcAttended, setCalcAttended] = useState(0);
  const [calcTotal, setCalcTotal] = useState(0);
  const [calcTarget, setCalcTarget] = useState(75);
  const [calcRemaining, setCalcRemaining] = useState<string>('');
  const [calcResult, setCalcResult] = useState<RecoveryResult | null>(null);

  // Faculty state
  const [courseFilter, setCourseFilter] = useState('');
  const [noteStudentId, setNoteStudentId] = useState('');
  const [noteCourseId, setNoteCourseId] = useState('');
  const [noteText, setNoteText] = useState('');

  // Admin state
  const [adminSearch, setAdminSearch] = useState('');
  const [adminPage, setAdminPage] = useState(1);
  const [configDraft, setConfigDraft] = useState<Partial<AcademicConfigData>>({});
  const [savingConfig, setSavingConfig] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      if (user.role === 'student') {
        const res = await intelligenceService.getStudentIntelligence();
        setData(res);
        setCalcAttended(res.overview.attendedClasses || 0);
        setCalcTotal(res.overview.totalClasses || 0);
        setCalcTarget(res.policy.minimumAttendancePercent || 75);
        setCalcResult(res.overallRecovery || null);
      } else if (user.role === 'faculty') {
        const res = await intelligenceService.getFacultyIntelligence(courseFilter || undefined);
        setData(res);
        if (res.courses?.length && !noteCourseId) setNoteCourseId(res.courses[0]._id);
      } else {
        const res = await intelligenceService.getAdminIntelligence({
          search: adminSearch,
          page: adminPage,
          limit: 8,
        });
        setData(res);
        setConfigDraft(res.config || {});
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load academic intelligence.'));
    } finally {
      setLoading(false);
    }
  }, [user, courseFilter, adminSearch, adminPage, noteCourseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await intelligenceService.runCalculator({
        attended: Number(calcAttended),
        total: Number(calcTotal),
        targetPercent: Number(calcTarget),
        remainingScheduledClasses: calcRemaining.trim() === '' ? null : Number(calcRemaining),
      });
      setCalcResult(res);
    } catch (err) {
      toast.error('Calculation failed', extractApiErrorMessage(err));
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteStudentId || !noteText.trim()) return;
    try {
      await intelligenceService.createNote({
        student: noteStudentId,
        course: noteCourseId || null,
        note: noteText.trim(),
      });
      setNoteText('');
      toast.success('Intervention note saved');
      loadData();
    } catch (err) {
      toast.error('Failed to save note', extractApiErrorMessage(err));
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await intelligenceService.updateConfig({
        minimumAttendancePercent: Number(configDraft.minimumAttendancePercent),
        moderateRiskAttendancePercent: Number(configDraft.moderateRiskAttendancePercent),
        highRiskAttendancePercent: Number(configDraft.highRiskAttendancePercent),
        moderateRiskExamPercent: Number(configDraft.moderateRiskExamPercent),
        highRiskExamPercent: Number(configDraft.highRiskExamPercent),
        warningCooldownHours: Number(configDraft.warningCooldownHours),
      });
      toast.success('Institutional thresholds updated');
      loadData();
    } catch (err) {
      toast.error('Update failed', extractApiErrorMessage(err));
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <AppShell
      title="Academic Intelligence"
      subtitle="Transparent, rule-based attendance recovery, support indicators & institutional analytics"
    >
      {loading ? (
        <div className="glass-panel rounded-2xl p-8 text-center font-mono text-xs text-cyan-300">
          Computing authorized academic intelligence...
        </div>
      ) : error ? (
        <div className="glass-panel rounded-2xl border border-rose-400/40 p-6 text-sm text-rose-200">
          {error}
        </div>
      ) : user?.role === 'student' && data ? (
        <div className="space-y-6">
          {/* Status Overview */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="glass-panel rounded-2xl p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Brain className="h-5 w-5 text-cyan-300" />
                  <h2 className="font-display text-base font-bold text-white">My Academic Status</h2>
                </div>
                <span
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    (PRIORITY_BADGE[data.overview.supportPriority] || PRIORITY_BADGE.low).cls
                  }`}
                >
                  {(PRIORITY_BADGE[data.overview.supportPriority] || PRIORITY_BADGE.low).label}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5">
                  <p className="font-mono text-[10px] uppercase text-slate-400">Overall Attendance</p>
                  <p className="mt-1 font-display text-2xl font-bold text-cyan-200">
                    {data.overview.attendancePercentage}%
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {data.overview.attendedClasses}/{data.overview.totalClasses} credited
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5">
                  <p className="font-mono text-[10px] uppercase text-slate-400">Published Exam Avg</p>
                  <p className="mt-1 font-display text-2xl font-bold text-violet-200">
                    {data.overview.publishedExamCount > 0 ? `${data.overview.examAveragePercentage}%` : '—'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {data.overview.publishedExamCount} published result(s)
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-3.5">
                  <p className="font-mono text-[10px] uppercase text-slate-400">Target Threshold</p>
                  <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
                    {data.policy.minimumAttendancePercent}%
                  </p>
                  <p className="text-[11px] text-slate-400">Advisory rule-based policy</p>
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-xl border border-cyan-400/20 bg-navy-950/60 p-4 text-xs">
                <p className="font-display font-semibold text-cyan-200">
                  Support Indicator Explanation & Recommendations
                </p>
                <ul className="space-y-1 text-slate-300">
                  {data.overview.reasons.map((r: string, i: number) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
                <ul className="space-y-1 pt-1 text-emerald-200/90">
                  {data.overview.recommendations.map((r: string, i: number) => (
                    <li key={i}>✓ {r}</li>
                  ))}
                </ul>
                <p className="pt-1 font-mono text-[10px] text-slate-400">
                  {data.overview.advisoryNotice}
                </p>
              </div>
            </div>

            {/* Attendance Recovery Calculator */}
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Calculator className="h-5 w-5 text-violet-300" />
                <h2 className="font-display text-base font-bold text-white">Recovery Calculator</h2>
              </div>
              <form onSubmit={handleCalculate} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-mono text-[10px] text-slate-400">Attended</span>
                    <input
                      type="number"
                      min={0}
                      value={calcAttended}
                      onChange={(e) => setCalcAttended(Number(e.target.value))}
                      className="cyber-input py-2 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-mono text-[10px] text-slate-400">Total Conducted</span>
                    <input
                      type="number"
                      min={0}
                      value={calcTotal}
                      onChange={(e) => setCalcTotal(Number(e.target.value))}
                      className="cyber-input py-2 text-xs"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="font-mono text-[10px] text-slate-400">Target %</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={calcTarget}
                      onChange={(e) => setCalcTarget(Number(e.target.value))}
                      className="cyber-input py-2 text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-mono text-[10px] text-slate-400">Remaining Classes</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="Optional"
                      value={calcRemaining}
                      onChange={(e) => setCalcRemaining(e.target.value)}
                      className="cyber-input py-2 text-xs"
                    />
                  </label>
                </div>
                <button type="submit" className="btn-cyber-primary w-full rounded-xl py-2 text-xs">
                  Calculate Recovery Target
                </button>
              </form>

              {calcResult && (
                <div className="mt-4 rounded-xl border border-violet-400/30 bg-navy-950/75 p-3.5 text-xs">
                  <p className="font-display font-semibold text-white">
                    {calcResult.classesNeeded === null
                      ? '100% Target Unachievable'
                      : calcResult.meetsTarget
                      ? `Target Met (${calcResult.currentPercentage}%)`
                      : `Need ${calcResult.classesNeeded} Consecutive Class(es)`}
                  </p>
                  <p className="mt-1 leading-relaxed text-slate-300">{calcResult.explanation}</p>
                </div>
              )}
            </div>
          </div>

          {/* Course Breakdown & Recent Alerts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="font-display text-sm font-bold text-white">Course-wise Attendance</h3>
              {data.courseBreakdown?.length > 0 ? (
                <div className="mt-3 h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.courseBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="courseCode" stroke="#94a3b8" fontSize={11} />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          background: '#081028',
                          border: '1px solid #334155',
                          borderRadius: '12px',
                        }}
                      />
                      <Bar dataKey="attendancePercentage" fill="#22d3ee" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="mt-4 text-xs text-slate-400">No course attendance records yet.</p>
              )}
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <h3 className="font-display text-sm font-bold text-white">My Attendance Alerts</h3>
              <div className="mt-3 space-y-2.5 max-h-60 overflow-y-auto">
                {data.recentAlerts?.length > 0 ? (
                  data.recentAlerts.map((a: any) => (
                    <div
                      key={a._id}
                      className="rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-xs"
                    >
                      <p className="font-semibold text-cyan-200">{a.title}</p>
                      <p className="mt-0.5 text-slate-300">{a.message}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">No attendance alerts recorded.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : user?.role === 'faculty' && data ? (
        <div className="space-y-6">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
            <div className="flex items-center gap-2.5">
              <Activity className="h-5 w-5 text-cyan-300" />
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Assigned Course Academic Monitoring
                </h2>
                <p className="text-xs text-slate-400">
                  Minimum threshold: {data.policy.minimumAttendancePercent}% (advisory only)
                </p>
              </div>
            </div>
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="cyber-input w-full py-2 text-xs sm:w-64"
            >
              <option value="">All Assigned Courses</option>
              {data.courses?.map((c: any) => (
                <option key={c._id} value={c._id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="font-display text-sm font-bold text-white">
                Students Needing Attendance Support
              </h3>
              <div className="mt-3 space-y-2.5 max-h-80 overflow-y-auto">
                {data.studentsNeedingSupport?.length > 0 ? (
                  data.studentsNeedingSupport.map((s: any, idx: number) => (
                    <div
                      key={`${s.studentId}-${s.courseId}-${idx}`}
                      className="rounded-xl border border-slate-800 bg-navy-950/75 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">
                          {s.studentName} ({s.courseCode})
                        </span>
                        <span className="font-mono text-amber-300">
                          {s.attendancePercentage}% ({s.supportPriority})
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{s.reasons[0]}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setNoteStudentId(s.studentId);
                          setNoteCourseId(s.courseId);
                        }}
                        className="mt-2 text-[11px] text-cyan-300 hover:underline"
                      >
                        Select for intervention note →
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">
                    All students in your selected courses currently meet attendance thresholds.
                  </p>
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-violet-300" />
                <h3 className="font-display text-sm font-bold text-white">
                  Human-Reviewed Intervention Notes
                </h3>
              </div>
              <form onSubmit={handleCreateNote} className="mt-3 space-y-2.5 text-xs">
                <input
                  type="text"
                  placeholder="Student ID (select from left list)"
                  value={noteStudentId}
                  onChange={(e) => setNoteStudentId(e.target.value)}
                  className="cyber-input py-2 text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="Record optional advising/mentoring note (min 5 chars)..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="cyber-input py-2 text-xs"
                />
                <button type="submit" className="btn-cyber-primary rounded-xl px-4 py-2 text-xs">
                  Save Intervention Note
                </button>
              </form>

              <div className="mt-4 space-y-2 max-h-44 overflow-y-auto">
                {data.notes?.map((n: any) => (
                  <div
                    key={n._id}
                    className="rounded-xl border border-slate-800 bg-navy-950/60 p-2.5 text-xs"
                  >
                    <p className="font-semibold text-cyan-200">
                      {n.student?.name} {n.course ? `(${n.course.code})` : ''} • {n.status}
                    </p>
                    <p className="text-slate-300">{n.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : user?.role === 'admin' && data ? (
        <div className="space-y-6">
          {/* Aggregate Distribution */}
          <div className="grid gap-4 sm:grid-cols-4">
            {[
              { label: 'High Support', val: data.distribution.high, cls: 'text-rose-300' },
              { label: 'Moderate Support', val: data.distribution.moderate, cls: 'text-amber-300' },
              { label: 'On Track (Low)', val: data.distribution.low, cls: 'text-emerald-300' },
              {
                label: 'Insufficient Data',
                val: data.distribution.insufficient_data,
                cls: 'text-cyan-300',
              },
            ].map((card) => (
              <div key={card.label} className="glass-panel rounded-2xl p-4">
                <p className="font-mono text-[10px] uppercase text-slate-400">{card.label}</p>
                <p className={`mt-1 font-display text-2xl font-bold ${card.cls}`}>{card.val}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Department Summaries */}
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="font-display text-sm font-bold text-white">
                Department-wise Attendance Summaries
              </h3>
              <div className="mt-3 space-y-2.5">
                {data.departmentSummaries?.map((d: any) => (
                  <div
                    key={d.departmentId}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950/70 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-white">
                      {d.code} — {d.name}
                    </span>
                    <span className="font-mono text-cyan-300">
                      {d.attendancePercentage}% ({d.attendedRecords}/{d.totalRecords})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Configurable Thresholds */}
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-cyan-300" />
                <h3 className="font-display text-sm font-bold text-white">
                  Institutional Support Thresholds
                </h3>
              </div>
              <form onSubmit={handleSaveConfig} className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-mono text-[10px] text-slate-400">Min Attendance %</span>
                  <input
                    type="number"
                    min={40}
                    max={95}
                    value={configDraft.minimumAttendancePercent ?? 75}
                    onChange={(e) =>
                      setConfigDraft((c) => ({
                        ...c,
                        minimumAttendancePercent: Number(e.target.value),
                      }))
                    }
                    className="cyber-input py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] text-slate-400">High Support Att %</span>
                  <input
                    type="number"
                    min={20}
                    max={90}
                    value={configDraft.highRiskAttendancePercent ?? 65}
                    onChange={(e) =>
                      setConfigDraft((c) => ({
                        ...c,
                        highRiskAttendancePercent: Number(e.target.value),
                      }))
                    }
                    className="cyber-input py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] text-slate-400">Moderate Exam %</span>
                  <input
                    type="number"
                    min={25}
                    max={90}
                    value={configDraft.moderateRiskExamPercent ?? 60}
                    onChange={(e) =>
                      setConfigDraft((c) => ({
                        ...c,
                        moderateRiskExamPercent: Number(e.target.value),
                      }))
                    }
                    className="cyber-input py-2 text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] text-slate-400">Cooldown (Hours)</span>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={configDraft.warningCooldownHours ?? 24}
                    onChange={(e) =>
                      setConfigDraft((c) => ({
                        ...c,
                        warningCooldownHours: Number(e.target.value),
                      }))
                    }
                    className="cyber-input py-2 text-xs"
                  />
                </label>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="btn-cyber-primary col-span-2 rounded-xl py-2 text-xs"
                >
                  {savingConfig ? 'Saving...' : 'Save Institutional Thresholds'}
                </button>
              </form>
            </div>
          </div>

          {/* Search & Pagination for Student Monitoring */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-300" />
                <h3 className="font-display text-sm font-bold text-white">
                  Academic Intervention Monitoring (Advisory Only)
                </h3>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search student..."
                  value={adminSearch}
                  onChange={(e) => {
                    setAdminPage(1);
                    setAdminSearch(e.target.value);
                  }}
                  className="cyber-input py-2 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">Attendance</th>
                    <th className="py-2 pr-3">Exam Avg</th>
                    <th className="py-2 pr-3">Support Level</th>
                    <th className="py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {data.monitoredStudents?.map((st: any) => (
                    <tr key={st.studentId}>
                      <td className="py-2.5 pr-3 font-medium text-white">{st.name}</td>
                      <td className="py-2.5 pr-3 font-mono text-cyan-300">
                        {st.attendancePercentage}% ({st.attendedClasses}/{st.totalClasses})
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-violet-200">
                        {st.examAveragePercentage !== null ? `${st.examAveragePercentage}%` : '—'}
                      </td>
                      <td className="py-2.5 pr-3 uppercase font-mono text-[10px]">
                        {st.supportPriority}
                      </td>
                      <td className="py-2.5 text-slate-300">{st.reasons?.[0]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.pagination && data.pagination.totalPages > 1 && (
              <div className="mt-3 flex items-center justify-end gap-2 text-xs">
                <button
                  type="button"
                  disabled={adminPage <= 1}
                  onClick={() => setAdminPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-700 px-3 py-1 text-slate-300 disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="font-mono text-slate-400">
                  {data.pagination.page} / {data.pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={adminPage >= data.pagination.totalPages}
                  onClick={() => setAdminPage((p) => p + 1)}
                  className="rounded-lg border border-slate-700 px-3 py-1 text-slate-300 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

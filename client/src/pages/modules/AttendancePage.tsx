import React, { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Plus, QrCode } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { FacultyQrSessionPanel } from '@/components/attendance/FacultyQrSessionPanel';
import { StudentQrScannerPanel } from '@/components/attendance/StudentQrScannerPanel';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  PaginationBar,
  StatCard,
  StatusBadge,
} from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type {
  AttendanceRecord,
  AttendanceSummary,
  Course,
  PaginationMeta,
  StudentRecord,
} from '@/types/campus';

export function AttendancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const canMark = user?.role === 'admin' || user?.role === 'faculty';

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [activeTab, setActiveTab] = useState<'records' | 'qr'>('records');
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    course: '',
    student: '',
    date: new Date().toISOString().slice(0, 10),
    status: 'present',
    remarks: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [attRes, repRes] = await Promise.all([
        campusService.listAttendance({ page, limit: 12, status: statusFilter || undefined }),
        campusService.getAttendanceReport(),
      ]);
      setRecords(attRes.data);
      setPagination(attRes.pagination);
      setSummary(repRes.summary);

      if (canMark) {
        const [cRes, sRes] = await Promise.all([
          campusService.listCourses({ mine: user?.role === 'faculty', limit: 50 }),
          campusService.listStudents({ limit: 100 }),
        ]);
        setCourses(cRes.data);
        setStudents(sRes.data);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load attendance data.'));
    }
  }, [page, canMark, user?.role, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMark = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.markAttendance(form);
      toast.success('Attendance marked');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error('Failed to mark attendance', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Attendance Tracker"
      subtitle="Live attendance records, percentage analytics & course-scoped marking"
    >
      {error && <ErrorBanner message={error} onRetry={load} />}

      {summary && (
        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          <StatCard
            label="Attendance %"
            value={`${summary.attendancePercentage}%`}
            icon={CheckSquare}
            accent="cyan"
          />
          <StatCard label="Present" value={summary.present} icon={CheckSquare} accent="emerald" />
          <StatCard label="Absent" value={summary.absent} icon={CheckSquare} accent="rose" />
          <StatCard label="Late / Excused" value={summary.late + summary.excused} icon={CheckSquare} accent="amber" />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('records')}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'records'
                ? 'border border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                : 'border border-slate-800 bg-navy-950/60 text-slate-400 hover:text-white'
            }`}
          >
            Attendance Records
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('qr')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'qr'
                ? 'border border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                : 'border border-slate-800 bg-navy-950/60 text-slate-400 hover:text-white'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            {canMark ? 'Dynamic QR Session' : 'Scan QR Attendance'}
          </button>
        </div>

        {activeTab === 'records' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="cyber-input max-w-xs"
            >
              <option value="">All Statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="excused">Excused</option>
            </select>

            {canMark && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="btn-cyber-primary px-4 py-2.5 text-xs"
              >
                <Plus className="h-4 w-4" />
                Mark Attendance
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === 'qr' ? (
        canMark ? (
          <FacultyQrSessionPanel courses={courses} onAttendanceChanged={load} />
        ) : (
          <StudentQrScannerPanel
            onCheckedIn={load}
            onViewHistory={() => setActiveTab('records')}
          />
        )
      ) : records.length === 0 ? (
        <EmptyState title="No attendance records" description="Attendance entries will appear here." />
      ) : (
        <div className="glass-panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-800 bg-navy-950/70 font-mono text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {records.map((r) => (
                  <tr key={r._id} className="hover:bg-navy-900/40">
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {new Date(r.date).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">
                      {r.course?.code} — {r.course?.name}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{r.student?.name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">{r.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <PaginationBar pagination={pagination} onPageChange={setPage} />
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Mark Attendance">
        <form onSubmit={handleMark} className="space-y-3">
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Course</label>
            <select
              required
              value={form.course}
              onChange={(e) => setForm({ ...form, course: e.target.value })}
              className="cyber-input"
            >
              <option value="">Select course</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Student</label>
            <select
              required
              value={form.student}
              onChange={(e) => setForm({ ...form, student: e.target.value })}
              className="cyber-input"
            >
              <option value="">Select student</option>
              {students.map((s) => (
                <option key={s._id} value={s.user._id}>
                  {s.rollNumber} — {s.user.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label="Date"
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="cyber-input"
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="late">Late</option>
                <option value="excused">Excused</option>
              </select>
            </div>
          </div>
          <InputField
            label="Remarks (Optional)"
            value={form.remarks}
            onChange={(e) => setForm({ ...form, remarks: e.target.value })}
          />
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Save Attendance
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}

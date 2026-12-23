import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { EmptyState, ErrorBanner, Modal, StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { Course, TimetableSlot } from '@/types/campus';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

export function TimetablePage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [schedule, setSchedule] = useState<Record<string, TimetableSlot[]>>({});
  const [courses, setCourses] = useState<Course[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    course: '',
    section: 'A',
    dayOfWeek: 'monday',
    startTime: '09:00',
    endTime: '10:30',
    room: '',
    type: 'lecture',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await campusService.getMyTimetable();
      setSchedule(res.schedule);
      if (isAdmin) {
        const cRes = await campusService.listCourses({ limit: 50 });
        setCourses(cRes.data);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load timetable.'));
    }
  }, [isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createTimetableSlot(form);
      toast.success('Timetable slot added');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error('Scheduling conflict or error', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteTimetableSlot(id);
      toast.success('Slot deleted');
      load();
    } catch (err) {
      toast.error('Delete failed', extractApiErrorMessage(err));
    }
  };

  const totalSlots = DAYS.reduce((acc, d) => acc + (schedule[d]?.length || 0), 0);

  return (
    <AppShell
      title="Smart Timetable"
      subtitle="Clash-free weekly schedule across faculty, classrooms & sections"
    >
      {isAdmin && (
        <div className="mb-5 flex justify-end">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Add Timetable Slot
          </button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      {totalSlots === 0 ? (
        <EmptyState
          title="No timetable slots"
          description="Weekly class sessions will appear here once scheduled."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {DAYS.map((day) => {
            const slots = schedule[day] || [];
            return (
              <div key={day} className="glass-panel rounded-2xl p-5">
                <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                  <h2 className="flex items-center gap-2 font-display text-sm font-bold capitalize text-cyan-200">
                    <CalendarDays className="h-4 w-4" />
                    {day}
                  </h2>
                  <span className="font-mono text-[11px] text-slate-400">{slots.length} slot(s)</span>
                </div>
                <div className="space-y-2.5">
                  {slots.length === 0 ? (
                    <p className="text-xs text-slate-500">No sessions</p>
                  ) : (
                    slots.map((slot) => (
                      <div
                        key={slot._id}
                        className="rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-white">
                              {slot.course?.code} — {slot.course?.name}
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-cyan-300">
                              {slot.startTime}–{slot.endTime} • Room {slot.room}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {slot.faculty?.name} • Sec {slot.section}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1.5">
                            <StatusBadge status={slot.type} />
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDelete(slot._id)}
                                className="text-rose-300 hover:text-rose-200"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Timetable Slot">
        <form onSubmit={handleCreate} className="space-y-3">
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
                  {c.code} — {c.name} (Sem {c.semester})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Day</label>
              <select
                value={form.dayOfWeek}
                onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })}
                className="cyber-input capitalize"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <InputField
              label="Room"
              required
              placeholder="QT-101"
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <InputField
              label="Start (HH:mm)"
              required
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            />
            <InputField
              label="End (HH:mm)"
              required
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
            />
            <InputField
              label="Section"
              required
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Schedule Slot
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}

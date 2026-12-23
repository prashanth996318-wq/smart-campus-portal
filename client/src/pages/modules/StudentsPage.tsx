import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  PaginationBar,
  StatusBadge,
} from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { Department, PaginationMeta, StudentRecord } from '@/types/campus';

export function StudentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    department: '',
    semester: '1',
    section: 'A',
    isActive: true,
  });

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    rollNumber: '',
    enrollmentNo: '',
    department: '',
    semester: '1',
    section: 'A',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stuRes, deptRes] = await Promise.all([
        campusService.listStudents({ page, limit: 10, search: search || undefined }),
        campusService.listDepartments({ limit: 50 }),
      ]);
      setStudents(stuRes.data);
      setPagination(stuRes.pagination);
      setDepartments(deptRes.data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load students.'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createStudent({
        ...form,
        semester: Number(form.semester),
        department: form.department || null,
      });
      toast.success('Student created');
      setModalOpen(false);
      setForm({
        name: '',
        email: '',
        password: '',
        rollNumber: '',
        enrollmentNo: '',
        department: '',
        semester: '1',
        section: 'A',
      });
      load();
    } catch (err) {
      toast.error('Create failed', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteStudent(id);
      toast.success('Student removed');
      load();
    } catch (err) {
      toast.error('Delete blocked', extractApiErrorMessage(err));
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    try {
      await campusService.updateStudent(editingStudent._id, {
        name: editForm.name,
        department: editForm.department || null,
        semester: Number(editForm.semester),
        section: editForm.section.toUpperCase(),
        isActive: editForm.isActive,
      });
      toast.success('Student updated');
      setEditingStudent(null);
      load();
    } catch (err) {
      toast.error('Update failed', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Student Directory"
      subtitle={
        isAdmin
          ? 'Manage all student records, departments & enrollments'
          : 'Students enrolled in your assigned courses'
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search name, email, roll number..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="cyber-input pl-10"
          />
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Add Student
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {!loading && students.length === 0 ? (
        <EmptyState title="No students found" description="Try adjusting your search or add a student." />
      ) : (
        <div className="glass-panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-800 bg-navy-950/70 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Roll / Enr</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Sem / Sec</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {students.map((s) => (
                  <tr key={s._id} className="hover:bg-navy-900/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{s.user?.name}</p>
                      <p className="text-xs text-slate-400">{s.user?.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-cyan-200">
                      {s.rollNumber}
                      <div className="text-[10px] text-slate-400">{s.enrollmentNo}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{s.department?.code || '—'}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      Sem {s.semester} ({s.section})
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.user?.isActive ? 'active' : 'inactive'} />
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudent(s);
                              setEditForm({
                                name: s.user?.name || '',
                                department: s.department?._id || '',
                                semester: String(s.semester),
                                section: s.section,
                                isActive: s.user?.isActive ?? true,
                              });
                            }}
                            className="rounded-lg p-1.5 text-cyan-300 hover:bg-cyan-500/15"
                            title="Edit student"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(s._id)}
                            className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                            title="Delete student"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Student">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label="Full Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <InputField
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <InputField
            label="Initial Password"
            isPassword
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label="Roll Number"
              required
              value={form.rollNumber}
              onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
            />
            <InputField
              label="Enrollment No"
              required
              value={form.enrollmentNo}
              onChange={(e) => setForm({ ...form, enrollmentNo: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase tracking-wider text-slate-300">
                Department
              </label>
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="cyber-input"
              >
                <option value="">None</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <InputField
              label="Semester"
              type="number"
              min={1}
              max={12}
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value })}
            />
            <InputField
              label="Section"
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Create Student
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingStudent)}
        onClose={() => setEditingStudent(null)}
        title={`Edit Student — ${editingStudent?.rollNumber || ''}`}
      >
        <form onSubmit={handleEdit} className="space-y-3">
          <InputField
            label="Full Name"
            required
            value={editForm.name}
            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Department</label>
              <select
                value={editForm.department}
                onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                className="cyber-input"
              >
                <option value="">None</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <InputField
              label="Semester"
              type="number"
              min={1}
              max={12}
              value={editForm.semester}
              onChange={(e) => setEditForm({ ...editForm, semester: e.target.value })}
            />
            <InputField
              label="Section"
              value={editForm.section}
              onChange={(e) => setEditForm({ ...editForm, section: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={editForm.isActive}
              onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
            />
            Account Active
          </label>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Save Changes
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}

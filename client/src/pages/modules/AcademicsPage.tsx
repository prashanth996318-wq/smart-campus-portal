import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Building2, Plus, Trash2, Users } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { ErrorBanner, Modal, StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { Course, Department, FacultyRecord } from '@/types/campus';

export function AcademicsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<'departments' | 'courses' | 'faculty'>('departments');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [faculty, setFaculty] = useState<FacultyRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [deptForm, setDeptForm] = useState({ name: '', code: '', building: '' });
  const [courseForm, setCourseForm] = useState({
    code: '',
    name: '',
    department: '',
    semester: '1',
    credits: '4',
    faculty: '',
  });
  const [facForm, setFacForm] = useState({
    name: '',
    email: '',
    password: '',
    employeeId: '',
    department: '',
    designation: 'Assistant Professor',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [dRes, cRes, fRes] = await Promise.all([
        campusService.listDepartments({ limit: 50 }),
        campusService.listCourses({ limit: 50 }),
        campusService.listFaculty({ limit: 50 }),
      ]);
      setDepartments(dRes.data);
      setCourses(cRes.data);
      setFaculty(fRes.data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load academic catalog.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (tab === 'departments') {
        await campusService.createDepartment(deptForm);
        setDeptForm({ name: '', code: '', building: '' });
      } else if (tab === 'courses') {
        await campusService.createCourse({
          ...courseForm,
          semester: Number(courseForm.semester),
          credits: Number(courseForm.credits),
          faculty: courseForm.faculty || null,
        });
        setCourseForm({ code: '', name: '', department: '', semester: '1', credits: '4', faculty: '' });
      } else {
        await campusService.createFaculty({
          ...facForm,
          department: facForm.department || null,
        });
        setFacForm({
          name: '',
          email: '',
          password: '',
          employeeId: '',
          department: '',
          designation: 'Assistant Professor',
        });
      }
      toast.success('Created successfully');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error('Operation failed', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      if (tab === 'departments') await campusService.deleteDepartment(id);
      else if (tab === 'courses') await campusService.deleteCourse(id);
      else await campusService.deleteFaculty(id);
      toast.success('Deleted');
      load();
    } catch (err) {
      toast.error('Delete blocked', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell title="Academics & Faculty" subtitle="Departments, courses & faculty directory">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {[
            { id: 'departments', label: 'Departments', icon: Building2 },
            { id: 'courses', label: 'Courses', icon: BookOpen },
            { id: 'faculty', label: 'Faculty', icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-cyan-400 bg-cyan-400/20 text-cyan-100'
                    : 'border-slate-800 bg-navy-950/60 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Add {tab === 'departments' ? 'Department' : tab === 'courses' ? 'Course' : 'Faculty'}
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {tab === 'departments' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => (
            <div key={d._id} className="glass-panel rounded-2xl p-5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-xs text-cyan-300">{d.code}</span>
                  <h3 className="mt-1 font-display text-base font-bold text-white">{d.name}</h3>
                  <p className="mt-1 text-xs text-slate-400">{d.building || 'Campus Block'}</p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(d._id)}
                    className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'courses' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <div key={c._id} className="glass-panel rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-violet-300">
                    {c.code} • Sem {c.semester} • {c.credits} Cr
                  </span>
                  <h3 className="mt-1 font-display text-base font-bold text-white">{c.name}</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {c.department?.code} • {c.faculty?.name || 'Unassigned'}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(c._id)}
                    className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'faculty' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {faculty.map((f) => (
            <div key={f._id} className="glass-panel rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-cyan-300">{f.employeeId}</span>
                  <h3 className="mt-1 font-display text-base font-bold text-white">{f.user?.name}</h3>
                  <p className="text-xs text-slate-400">{f.designation}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {f.department?.name || 'General'} {f.officeRoom ? `• ${f.officeRoom}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <StatusBadge status={f.department?.code || 'FAC'} />
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(f._id)}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Create ${tab === 'departments' ? 'Department' : tab === 'courses' ? 'Course' : 'Faculty'}`}
      >
        <form onSubmit={handleCreate} className="space-y-3">
          {tab === 'departments' && (
            <>
              <InputField
                label="Department Name"
                required
                value={deptForm.name}
                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              />
              <InputField
                label="Code"
                required
                value={deptForm.code}
                onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
              />
              <InputField
                label="Building"
                value={deptForm.building}
                onChange={(e) => setDeptForm({ ...deptForm, building: e.target.value })}
              />
            </>
          )}

          {tab === 'courses' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <InputField
                  label="Course Code"
                  required
                  value={courseForm.code}
                  onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                />
                <InputField
                  label="Course Name"
                  required
                  value={courseForm.name}
                  onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-display text-xs uppercase text-slate-300">Department</label>
                <select
                  required
                  value={courseForm.department}
                  onChange={(e) => setCourseForm({ ...courseForm, department: e.target.value })}
                  className="cyber-input"
                >
                  <option value="">Select department</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <InputField
                  label="Semester"
                  type="number"
                  min={1}
                  max={12}
                  value={courseForm.semester}
                  onChange={(e) => setCourseForm({ ...courseForm, semester: e.target.value })}
                />
                <InputField
                  label="Credits"
                  type="number"
                  min={1}
                  max={10}
                  value={courseForm.credits}
                  onChange={(e) => setCourseForm({ ...courseForm, credits: e.target.value })}
                />
                <div className="space-y-1.5">
                  <label className="block font-display text-xs uppercase text-slate-300">Faculty</label>
                  <select
                    value={courseForm.faculty}
                    onChange={(e) => setCourseForm({ ...courseForm, faculty: e.target.value })}
                    className="cyber-input"
                  >
                    <option value="">Unassigned</option>
                    {faculty.map((f) => (
                      <option key={f._id} value={f.user._id}>
                        {f.user.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          {tab === 'faculty' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <InputField
                  label="Full Name"
                  required
                  value={facForm.name}
                  onChange={(e) => setFacForm({ ...facForm, name: e.target.value })}
                />
                <InputField
                  label="Email"
                  type="email"
                  required
                  value={facForm.email}
                  onChange={(e) => setFacForm({ ...facForm, email: e.target.value })}
                />
              </div>
              <InputField
                label="Initial Password"
                isPassword
                required
                value={facForm.password}
                onChange={(e) => setFacForm({ ...facForm, password: e.target.value })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <InputField
                  label="Employee ID"
                  required
                  value={facForm.employeeId}
                  onChange={(e) => setFacForm({ ...facForm, employeeId: e.target.value })}
                />
                <InputField
                  label="Designation"
                  value={facForm.designation}
                  onChange={(e) => setFacForm({ ...facForm, designation: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block font-display text-xs uppercase text-slate-300">Department</label>
                <select
                  value={facForm.department}
                  onChange={(e) => setFacForm({ ...facForm, department: e.target.value })}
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
            </>
          )}
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Save
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}

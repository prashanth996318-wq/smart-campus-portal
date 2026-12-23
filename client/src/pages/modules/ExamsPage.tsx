import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { EmptyState, ErrorBanner, Modal, StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { Course, Exam, ExamResult, StudentRecord } from '@/types/campus';

export function ExamsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';
  const canGrade = user?.role === 'admin' || user?.role === 'faculty';

  const [exams, setExams] = useState<Exam[]>([]);
  const [myResults, setMyResults] = useState<ExamResult[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [gradeExam, setGradeExam] = useState<Exam | null>(null);
  const [viewResultsExam, setViewResultsExam] = useState<Exam | null>(null);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);

  const [examForm, setExamForm] = useState({
    title: '',
    course: '',
    type: 'midterm',
    date: new Date().toISOString().slice(0, 10),
    startTime: '10:00',
    durationMinutes: '90',
    maxMarks: '100',
    room: 'HALL-A',
  });

  const [gradeForm, setGradeForm] = useState({
    student: '',
    marksObtained: '85',
    remarks: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const exRes = await campusService.listExams({ limit: 50 });
      setExams(exRes.data);

      if (user?.role === 'student') {
        const resData = await campusService.getMyResults();
        setMyResults(resData.results);
      }
      if (canGrade) {
        const [cRes, sRes] = await Promise.all([
          campusService.listCourses({ mine: user?.role === 'faculty', limit: 50 }),
          campusService.listStudents({ limit: 100 }),
        ]);
        setCourses(cRes.data);
        setStudents(sRes.data);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load examinations.'));
    }
  }, [canGrade, user?.role]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createExam({
        ...examForm,
        durationMinutes: Number(examForm.durationMinutes),
        maxMarks: Number(examForm.maxMarks),
      });
      toast.success('Examination created');
      setCreateOpen(false);
      load();
    } catch (err) {
      toast.error('Failed to create exam', extractApiErrorMessage(err));
    }
  };

  const handlePublish = async (id: string) => {
    try {
      await campusService.publishExam(id);
      toast.success('Exam results published');
      load();
    } catch (err) {
      toast.error('Publish failed', extractApiErrorMessage(err));
    }
  };

  const handleAddGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeExam) return;
    try {
      await campusService.addExamResult(gradeExam._id, {
        student: gradeForm.student,
        marksObtained: Number(gradeForm.marksObtained),
        remarks: gradeForm.remarks,
      });
      toast.success('Result recorded');
      setGradeExam(null);
      load();
    } catch (err) {
      toast.error('Grading failed', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteExam(id);
      toast.success('Exam deleted');
      load();
    } catch (err) {
      toast.error('Delete blocked', extractApiErrorMessage(err));
    }
  };

  const handleViewResults = async (ex: Exam) => {
    setViewResultsExam(ex);
    try {
      const list = await campusService.getExamResults(ex._id);
      setExamResults(list);
    } catch (err) {
      toast.error('Failed to load results', extractApiErrorMessage(err));
      setExamResults([]);
    }
  };

  return (
    <AppShell title="Examinations & Results" subtitle="Exam schedules, grading & official transcripts">
      {isAdmin && (
        <div className="mb-5 flex justify-end">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Schedule Exam
          </button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {exams.length === 0 ? (
            <div className="col-span-full">
              <EmptyState title="No examinations" description="Scheduled exams will appear here." />
            </div>
          ) : (
            exams.map((ex) => (
              <div key={ex._id} className="glass-panel rounded-2xl p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs uppercase text-cyan-300">
                      {ex.course?.code} • {ex.type}
                    </span>
                    <h3 className="mt-1 font-display text-base font-bold text-white">{ex.title}</h3>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {new Date(ex.date).toLocaleDateString()} • {ex.startTime} • {ex.maxMarks} Marks
                    </p>
                  </div>
                  <StatusBadge status={ex.status} />
                </div>

                {(isAdmin || canGrade) && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                    {canGrade && (
                      <button
                        type="button"
                        onClick={() => handleViewResults(ex)}
                        className="rounded-lg border border-slate-700 bg-navy-950/70 px-3 py-1 text-xs text-slate-200 hover:border-cyan-400/50"
                      >
                        View Results
                      </button>
                    )}
                    {canGrade && ex.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => setGradeExam(ex)}
                        className="rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
                      >
                        Enter Marks
                      </button>
                    )}
                    {isAdmin && ex.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => handlePublish(ex._id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Publish
                      </button>
                    )}
                    {isAdmin && ex.status !== 'published' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(ex._id)}
                        className="ml-auto rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {user?.role === 'student' && (
          <div className="glass-panel rounded-2xl p-6">
            <h2 className="mb-4 flex items-center gap-2 font-display text-base font-bold text-white">
              <Award className="h-5 w-5 text-violet-300" />
              My Published Results
            </h2>
            {myResults.length === 0 ? (
              <p className="text-sm text-slate-400">No published results yet.</p>
            ) : (
              <div className="space-y-2.5">
                {myResults.map((r) => (
                  <div
                    key={r._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-navy-950/60 p-4 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {r.exam?.title} ({r.course?.code})
                      </p>
                      <p className="mt-0.5 text-slate-400">{r.remarks || 'Graded'}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-cyan-200">
                        {r.marksObtained} / {r.exam?.maxMarks}
                      </span>
                      <StatusBadge status={r.grade} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Examination">
        <form onSubmit={handleCreateExam} className="space-y-3">
          <InputField
            label="Exam Title"
            required
            value={examForm.title}
            onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Course</label>
              <select
                required
                value={examForm.course}
                onChange={(e) => setExamForm({ ...examForm, course: e.target.value })}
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
              <label className="block font-display text-xs uppercase text-slate-300">Type</label>
              <select
                value={examForm.type}
                onChange={(e) => setExamForm({ ...examForm, type: e.target.value })}
                className="cyber-input"
              >
                <option value="midterm">Midterm</option>
                <option value="final">Final</option>
                <option value="quiz">Quiz</option>
                <option value="practical">Practical</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <InputField
              label="Date"
              type="date"
              required
              value={examForm.date}
              onChange={(e) => setExamForm({ ...examForm, date: e.target.value })}
            />
            <InputField
              label="Start (HH:mm)"
              required
              value={examForm.startTime}
              onChange={(e) => setExamForm({ ...examForm, startTime: e.target.value })}
            />
            <InputField
              label="Max Marks"
              type="number"
              required
              value={examForm.maxMarks}
              onChange={(e) => setExamForm({ ...examForm, maxMarks: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Create Exam
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(gradeExam)}
        onClose={() => setGradeExam(null)}
        title={`Enter Result — ${gradeExam?.title || ''}`}
      >
        <form onSubmit={handleAddGrade} className="space-y-3">
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Student</label>
            <select
              required
              value={gradeForm.student}
              onChange={(e) => setGradeForm({ ...gradeForm, student: e.target.value })}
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
          <InputField
            label={`Marks Obtained (Max ${gradeExam?.maxMarks || 100})`}
            type="number"
            min={0}
            max={gradeExam?.maxMarks || 100}
            required
            value={gradeForm.marksObtained}
            onChange={(e) => setGradeForm({ ...gradeForm, marksObtained: e.target.value })}
          />
          <InputField
            label="Remarks"
            value={gradeForm.remarks}
            onChange={(e) => setGradeForm({ ...gradeForm, remarks: e.target.value })}
          />
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Save Result
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewResultsExam)}
        onClose={() => setViewResultsExam(null)}
        title={`Exam Results — ${viewResultsExam?.title || ''}`}
      >
        <div className="space-y-2.5">
          {examResults.length === 0 ? (
            <p className="text-sm text-slate-400">No marks recorded for this exam yet.</p>
          ) : (
            examResults.map((r) => (
              <div
                key={r._id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{r.student?.name}</p>
                  <p className="text-slate-400">{r.student?.email}</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-bold text-cyan-200">
                    {r.marksObtained} / {viewResultsExam?.maxMarks}
                  </span>
                  <StatusBadge status={r.grade} />
                </div>
              </div>
            ))
          )}
        </div>
      </Modal>
    </AppShell>
  );
}

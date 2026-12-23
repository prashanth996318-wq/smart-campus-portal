import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { EmptyState, ErrorBanner, Modal, StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { Complaint } from '@/types/campus';

export function ComplaintsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeComplaint, setActiveComplaint] = useState<Complaint | null>(null);

  const [form, setForm] = useState({
    category: 'it',
    priority: 'medium',
    subject: '',
    description: '',
  });

  const [statusForm, setStatusForm] = useState({
    status: 'In Progress',
    resolutionNote: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await campusService.listComplaints({ limit: 50 });
      setComplaints(res.data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load complaints.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createComplaint(form);
      toast.success('Complaint ticket submitted');
      setCreateOpen(false);
      setForm({ category: 'it', priority: 'medium', subject: '', description: '' });
      load();
    } catch (err) {
      toast.error('Submission failed', extractApiErrorMessage(err));
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeComplaint) return;
    try {
      await campusService.updateComplaintStatus(activeComplaint._id, statusForm);
      toast.success('Status updated');
      setActiveComplaint(null);
      load();
    } catch (err) {
      toast.error('Update failed', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteComplaint(id);
      toast.success('Complaint removed');
      load();
    } catch (err) {
      toast.error('Cannot delete', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Complaints & Helpdesk"
      subtitle="Submit service tickets & track live resolution status"
    >
      {!isAdmin && (
        <div className="mb-5 flex justify-end">
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Submit Complaint
          </button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      {complaints.length === 0 ? (
        <EmptyState
          title="No complaint tickets"
          description="Submitted helpdesk tickets will appear here."
        />
      ) : (
        <div className="space-y-4">
          {complaints.map((c) => (
            <div key={c._id} className="glass-panel rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs text-cyan-300">
                    {c.ticketNo} • {c.category.toUpperCase()}
                  </span>
                  <h3 className="mt-1 font-display text-base font-bold text-white">{c.subject}</h3>
                  {isAdmin && (
                    <p className="text-xs text-slate-400">
                      Submitted by {c.submittedBy?.name} ({c.submittedBy?.email})
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={c.priority} />
                  <StatusBadge status={c.status} />
                </div>
              </div>

              <p className="mt-3 text-sm text-slate-300">{c.description}</p>
              {c.resolutionNote && (
                <div className="mt-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  Resolution: {c.resolutionNote}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-xs text-slate-400">
                <span className="font-mono">{new Date(c.createdAt).toLocaleString()}</span>
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveComplaint(c);
                        setStatusForm({
                          status: c.status,
                          resolutionNote: c.resolutionNote || '',
                        });
                      }}
                      className="rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-3 py-1 font-semibold text-cyan-200"
                    >
                      Update Status
                    </button>
                  )}
                  {(isAdmin || c.status === 'Pending') && (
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
            </div>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Submit Complaint">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="cyber-input"
              >
                <option value="it">IT / Wi-Fi</option>
                <option value="academic">Academic</option>
                <option value="hostel">Hostel</option>
                <option value="facility">Facility</option>
                <option value="fee">Fee</option>
                <option value="library">Library</option>
                <option value="transport">Transport</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="cyber-input"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <InputField
            label="Subject"
            required
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
          />
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Description</label>
            <textarea
              required
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="cyber-input"
            />
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Submit Ticket
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(activeComplaint)}
        onClose={() => setActiveComplaint(null)}
        title={`Update Ticket ${activeComplaint?.ticketNo || ''}`}
      >
        <form onSubmit={handleUpdateStatus} className="space-y-3">
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Status</label>
            <select
              value={statusForm.status}
              onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
              className="cyber-input"
            >
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">
              Resolution Note
            </label>
            <textarea
              rows={3}
              value={statusForm.resolutionNote}
              onChange={(e) => setStatusForm({ ...statusForm, resolutionNote: e.target.value })}
              className="cyber-input"
            />
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Save Status
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}

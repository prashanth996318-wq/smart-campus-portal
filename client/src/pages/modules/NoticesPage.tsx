import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Pin, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { EmptyState, ErrorBanner, Modal, StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { Notice } from '@/types/campus';

export function NoticesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [notices, setNotices] = useState<Notice[]>([]);
  const [category, setCategory] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'general',
    priority: 'normal',
    isPinned: false,
    isPublished: true,
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await campusService.listNotices({
        limit: 50,
        category: category || undefined,
      });
      setNotices(res.data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load notices.'));
    }
  }, [category]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createNotice(form);
      toast.success('Notice saved');
      setModalOpen(false);
      setForm({
        title: '',
        description: '',
        category: 'general',
        priority: 'normal',
        isPinned: false,
        isPublished: true,
      });
      load();
    } catch (err) {
      toast.error('Create failed', extractApiErrorMessage(err));
    }
  };

  const handlePublish = async (id: string) => {
    try {
      await campusService.publishNotice(id);
      toast.success('Notice published');
      load();
    } catch (err) {
      toast.error('Publish failed', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteNotice(id);
      toast.success('Notice deleted');
      load();
    } catch (err) {
      toast.error('Delete failed', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell title="Campus Notices" subtitle="Official announcements, exam circulars & alerts">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="cyber-input max-w-xs"
        >
          <option value="">All Categories</option>
          <option value="academic">Academic</option>
          <option value="exam">Exam</option>
          <option value="event">Event</option>
          <option value="fee">Fee</option>
          <option value="general">General</option>
          <option value="urgent">Urgent</option>
        </select>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            New Notice
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {notices.length === 0 ? (
        <EmptyState title="No notices" description="Published campus notices will appear here." />
      ) : (
        <div className="space-y-4">
          {notices.map((n) => (
            <div key={n._id} className="glass-panel rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {n.isPinned && <Pin className="h-3.5 w-3.5 text-cyan-300" />}
                    <span className="font-mono text-[11px] uppercase text-cyan-300">
                      {n.category}
                    </span>
                    {!n.isPublished && <StatusBadge status="draft" />}
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{n.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={n.priority} />
                  {isAdmin && !n.isPublished && (
                    <button
                      type="button"
                      onClick={() => handlePublish(n._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Publish
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(n._id)}
                      className="rounded-lg p-1.5 text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">{n.description}</p>
              <div className="mt-3 flex items-center gap-3 font-mono text-[11px] text-slate-500">
                <Bell className="h-3.5 w-3.5" />
                <span>
                  {n.publishedAt ? `Published ${new Date(n.publishedAt).toLocaleDateString()}` : 'Unpublished Draft'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Notice">
        <form onSubmit={handleCreate} className="space-y-3">
          <InputField
            label="Title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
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
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="cyber-input"
              >
                <option value="general">General</option>
                <option value="academic">Academic</option>
                <option value="exam">Exam</option>
                <option value="fee">Fee</option>
                <option value="event">Event</option>
                <option value="urgent">Urgent</option>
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
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div className="flex gap-5 pt-1 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isPinned}
                onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
              />
              Pin Notice
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              />
              Publish Immediately
            </label>
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Create Notice
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}

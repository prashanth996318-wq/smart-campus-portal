import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, MapPin, Plus, Trash2, Users } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { EmptyState, ErrorBanner, Modal, StatusBadge } from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { CampusEvent } from '@/types/campus';

export function EventsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'hackathon',
    location: '',
    date: new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10),
    startTime: '10:00',
    organizer: '',
    capacity: '150',
    status: 'published',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await campusService.listEvents({ limit: 50 });
      setEvents(res.data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load events.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createEvent({
        ...form,
        capacity: Number(form.capacity),
      });
      toast.success('Event created');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error('Create failed', extractApiErrorMessage(err));
    }
  };

  const handleRsvp = async (ev: CampusEvent) => {
    try {
      if (ev.isRegistered) {
        await campusService.cancelEventRsvp(ev._id);
        toast.info('RSVP cancelled');
      } else {
        await campusService.rsvpEvent(ev._id);
        toast.success('Registered for event!');
      }
      load();
    } catch (err) {
      toast.error('RSVP failed', extractApiErrorMessage(err));
    }
  };

  const handlePublish = async (id: string) => {
    try {
      await campusService.publishEvent(id);
      toast.success('Event published');
      load();
    } catch (err) {
      toast.error('Publish failed', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteEvent(id);
      toast.success('Event deleted');
      load();
    } catch (err) {
      toast.error('Delete failed', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell title="Campus Events" subtitle="Hackathons, workshops, cultural nights & live RSVP">
      {isAdmin && (
        <div className="mb-5 flex justify-end">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Create Event
          </button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      {events.length === 0 ? (
        <EmptyState title="No events" description="Published campus events will appear here." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
            <div key={ev._id} className="glass-panel flex flex-col justify-between rounded-2xl p-6">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-violet-300">
                    {ev.category}
                  </span>
                  <StatusBadge status={ev.status} />
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-white">{ev.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{ev.description}</p>

                <div className="mt-4 space-y-1.5 font-mono text-[11px] text-slate-400">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-cyan-300" />
                    {new Date(ev.date).toLocaleDateString()} • {ev.startTime}
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-cyan-300" />
                    {ev.location} ({ev.organizer})
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-cyan-300" />
                    {ev.attendeeCount} / {ev.capacity} registered
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4">
                {ev.status === 'published' && (
                  <button
                    type="button"
                    onClick={() => handleRsvp(ev)}
                    className={`flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      ev.isRegistered
                        ? 'border border-rose-400/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                        : 'btn-cyber-primary py-2'
                    }`}
                  >
                    {ev.isRegistered ? 'Cancel RSVP' : 'RSVP Now'}
                  </button>
                )}
                {isAdmin && ev.status === 'draft' && (
                  <button
                    type="button"
                    onClick={() => handlePublish(ev._id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Publish
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(ev._id)}
                    className="rounded-xl p-2 text-rose-300 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Campus Event">
        <form onSubmit={handleCreate} className="space-y-3">
          <InputField
            label="Event Title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Description</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="cyber-input"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label="Location"
              required
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
            <InputField
              label="Organizer"
              required
              value={form.organizer}
              onChange={(e) => setForm({ ...form, organizer: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <InputField
              label="Date"
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
            <InputField
              label="Start (HH:mm)"
              required
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            />
            <InputField
              label="Capacity"
              type="number"
              min={1}
              required
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Create Event
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}

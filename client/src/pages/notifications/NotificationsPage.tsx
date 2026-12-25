import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import { useNotifications } from '@/context/NotificationContext';
import {
  notificationService,
  type NotificationCategory,
  type NotificationItem,
  type NotificationPriority,
} from '@/services/notificationService';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';

const CATEGORIES: Array<{ value: NotificationCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'academic_alert', label: 'Alerts' },
  { value: 'exam', label: 'Exams' },
  { value: 'timetable', label: 'Timetable' },
  { value: 'fee', label: 'Fees' },
  { value: 'notice', label: 'Notices' },
  { value: 'event', label: 'Events' },
  { value: 'complaint', label: 'Complaints' },
];

const formatRelative = (iso: string) => {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
};

export function NotificationsPage() {
  const toast = useToast();
  const {
    unreadCount,
    markAsRead: markReadCtx,
    markAllAsRead: markAllCtx,
    deleteNotification: deleteCtx,
    refreshNotifications,
  } = useNotifications();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [category, setCategory] = useState<NotificationCategory | 'all'>('all');
  const [priority, setPriority] = useState<NotificationPriority | 'all'>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (targetPage = page, append = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await notificationService.list({
          page: targetPage,
          limit: 15,
          ...(category !== 'all' ? { category } : {}),
          ...(priority !== 'all' ? { priority } : {}),
          ...(readFilter === 'unread' ? { isRead: 'false' } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        });
        setItems((prev) => (append ? [...prev, ...res.data] : res.data));
        setTotalPages(res.pagination.totalPages);
      } catch (err) {
        setError(extractApiErrorMessage(err, 'Failed to load notifications.'));
      } finally {
        setLoading(false);
      }
    },
    [category, priority, readFilter, search, page]
  );

  useEffect(() => {
    setPage(1);
    load(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, priority, readFilter, search]);

  const handleMarkRead = async (id: string) => {
    await markReadCtx(id);
    setItems((prev) =>
      prev.map((n) => (n._id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
    );
  };

  const handleMarkAll = async () => {
    await markAllCtx();
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleDelete = async (id: string) => {
    await deleteCtx(id);
    setItems((prev) => prev.filter((n) => n._id !== id));
  };

  const handleSyncReminders = async () => {
    try {
      const res = await notificationService.syncReminders();
      toast.info('Reminders synced', `${res.created} new reminder(s) checked.`);
      load(1, false);
      refreshNotifications();
    } catch (err) {
      toast.error('Sync failed', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell
      title="Notification Centre"
      subtitle="Real-time academic, attendance, fee, event, notice & complaint updates"
    >
      <div className="space-y-4">
        {/* Controls */}
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReadFilter('all')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  readFilter === 'all'
                    ? 'border border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setReadFilter('unread')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  readFilter === 'unread'
                    ? 'border border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSyncReminders}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sync Reminders
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-400/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-400/25"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark All Read
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                aria-label="Search notifications"
                placeholder="Search notifications..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="cyber-input py-2 pl-8 text-xs"
              />
            </div>

            <select
              aria-label="Filter by priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as NotificationPriority | 'all')}
              className="cyber-input w-full py-2 text-xs sm:w-40"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1" role="tablist" aria-label="Notification categories">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                role="tab"
                aria-selected={category === c.value}
                onClick={() => setCategory(c.value)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  category === c.value
                    ? 'border border-cyan-400/45 bg-cyan-400/15 text-cyan-200'
                    : 'border border-slate-800/80 bg-navy-950/50 text-slate-400 hover:text-slate-200'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        <div className="space-y-2.5">
          {loading && items.length === 0 ? (
            <div className="glass-panel rounded-2xl p-8 text-center font-mono text-xs text-cyan-300">
              Loading Notification Centre...
            </div>
          ) : error ? (
            <div className="glass-panel rounded-2xl border border-rose-400/40 p-5 text-xs text-rose-200">
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-xs text-slate-400">
              <Bell className="mx-auto mb-2 h-6 w-6 text-slate-500" />
              No notifications match your current filters.
            </div>
          ) : (
            items.map((item) => (
              <article
                key={item._id}
                className={`glass-panel rounded-2xl border p-4 transition ${
                  item.isRead
                    ? 'border-slate-800/80 opacity-85'
                    : 'border-cyan-400/40 shadow-glow'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-cyan-400/35 bg-cyan-400/10 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-200">
                      {item.category.replace('_', ' ')}
                    </span>
                    {item.priority && item.priority !== 'normal' && (
                      <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] uppercase text-amber-300">
                        {item.priority}
                      </span>
                    )}
                    {!item.isRead && (
                      <span className="rounded-md bg-cyan-400/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                        NEW
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item._id)}
                        aria-label={`Mark "${item.title}" as read`}
                        className="rounded-lg border border-cyan-400/30 p-1.5 text-cyan-300 hover:bg-cyan-400/15"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item._id)}
                      aria-label={`Delete "${item.title}"`}
                      className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="mt-2 font-display text-sm font-bold text-white">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.message}</p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    {formatRelative(item.createdAt)} • {new Date(item.createdAt).toLocaleString()}
                  </span>
                  {item.link && item.link.startsWith('/portal') && (
                    <Link
                      to={item.link}
                      className="inline-flex items-center gap-1 font-medium text-cyan-300 hover:text-cyan-200"
                    >
                      Open Module
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </article>
            ))
          )}
        </div>

        {page < totalPages && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                const next = page + 1;
                setPage(next);
                load(next, true);
              }}
              className="rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20"
            >
              {loading ? 'Loading...' : 'Load More Notifications'}
            </button>
          </div>
        )}
      </div>
    </AppShell>
  );
}

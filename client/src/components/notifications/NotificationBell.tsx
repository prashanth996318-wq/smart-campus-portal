import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Info,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useNotifications } from '@/context/NotificationContext';
import type { NotificationCategory, NotificationSeverity } from '@/services/notificationService';

const SEVERITY_STYLE: Record<
  NotificationSeverity,
  { badge: string; label: string; Icon: typeof CheckCircle2 }
> = {
  present: {
    badge: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    label: 'Present',
    Icon: CheckCircle2,
  },
  absent: {
    badge: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
    label: 'Absent',
    Icon: XCircle,
  },
  late: {
    badge: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    label: 'Late',
    Icon: Clock,
  },
  excused: {
    badge: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300',
    label: 'Excused',
    Icon: Info,
  },
  warning: {
    badge: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    label: 'Warning',
    Icon: AlertTriangle,
  },
  info: {
    badge: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300',
    label: 'Update',
    Icon: Info,
  },
};

const CATEGORY_OPTIONS: Array<{ value: NotificationCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'exam', label: 'Exams' },
  { value: 'timetable', label: 'Timetable' },
  { value: 'fee', label: 'Fees' },
  { value: 'notice', label: 'Notices' },
  { value: 'event', label: 'Events' },
  { value: 'complaint', label: 'Complaints' },
  { value: 'academic_alert', label: 'Alerts' },
];

export function NotificationBell() {
  const {
    notifications,
    unreadCount,
    loading,
    error,
    realtimeConnected,
    categoryFilter,
    setCategoryFilter,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative z-50">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open notifications"
        aria-expanded={open}
        aria-haspopup="true"
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/30 bg-navy-900/75 text-cyan-200 transition hover:border-cyan-300/60 hover:bg-cyan-400/10"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} unread notifications`}
            className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 px-1 font-mono text-[10px] font-bold text-obsidian shadow-glow"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            role="region"
            aria-label="Notifications panel"
            className="fixed left-3 right-3 top-16 z-50 flex max-h-[78vh] flex-col overflow-hidden rounded-2xl border border-cyan-400/45 bg-[#060d20] shadow-[0_24px_64px_rgba(2,6,23,0.96)] sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[410px]"
          >
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#040917] px-4 py-3">
              <div>
                <p className="font-display text-sm font-bold text-white">Notifications</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                  {realtimeConnected ? 'Live Socket Connected' : 'Sync Polling Active'}
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-400/20"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Filter notifications by category"
              className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 bg-[#071026] px-3 py-2.5"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === opt.value}
                  onClick={() => setCategoryFilter(opt.value)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    categoryFilter === opt.value
                      ? 'border border-cyan-400/50 bg-cyan-400/20 text-cyan-100'
                      : 'border border-transparent text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto bg-[#060d20] p-3">
              {loading ? (
                <p className="py-6 text-center font-mono text-xs text-slate-400">
                  Loading notifications...
                </p>
              ) : error ? (
                <p className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {error}
                </p>
              ) : notifications.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No notifications in this category yet.
                </p>
              ) : (
                notifications.map((item) => {
                  const sev = SEVERITY_STYLE[item.severity] || SEVERITY_STYLE.info;
                  const SevIcon = sev.Icon;
                  return (
                    <div
                      key={item._id}
                      className={`rounded-xl border p-3 transition ${
                        item.isRead
                          ? 'border-slate-800 bg-[#091128]'
                          : 'border-cyan-400/45 bg-[#0d1736]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${sev.badge}`}
                        >
                          <SevIcon className="h-3 w-3" />
                          {sev.label}
                        </span>
                        <div className="flex items-center gap-1">
                          {!item.isRead && (
                            <button
                              type="button"
                              onClick={() => markAsRead(item._id)}
                              title="Mark as read"
                              aria-label="Mark notification as read"
                              className="rounded p-1 text-cyan-300 hover:bg-cyan-400/15"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteNotification(item._id)}
                            title="Delete notification"
                            aria-label="Delete notification"
                            className="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="mt-1.5 font-display text-xs font-semibold text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                        {item.message}
                      </p>

                      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                        <span>{new Date(item.createdAt).toLocaleString()}</span>
                        {item.link && item.link.startsWith('/portal') && (
                          <Link
                            to={item.link}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-0.5 text-cyan-300 hover:text-cyan-200"
                          >
                            Open
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="border-t border-slate-800/80 bg-navy-950/80 px-4 py-2.5 text-center">
              <Link
                to="/portal/notifications"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 font-display text-xs font-semibold text-cyan-300 hover:text-cyan-200"
              >
                Open Notification Centre
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

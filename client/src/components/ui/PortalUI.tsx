import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';
import type { PaginationMeta } from '@/types/campus';

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'cyan',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'cyan' | 'blue' | 'violet' | 'emerald' | 'amber' | 'rose';
}) {
  const palette: Record<string, string> = {
    cyan: 'text-cyan-300 border-cyan-400/30 bg-cyan-400/10',
    blue: 'text-blue-300 border-blue-400/30 bg-blue-400/10',
    violet: 'text-violet-300 border-violet-400/30 bg-violet-400/10',
    emerald: 'text-emerald-300 border-emerald-400/30 bg-emerald-400/10',
    amber: 'text-amber-300 border-amber-400/30 bg-amber-400/10',
    rose: 'text-rose-300 border-rose-400/30 bg-rose-400/10',
  };

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="glass-panel rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">
            {label}
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
        </div>
        <div className={`rounded-xl border p-2.5 ${palette[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </motion.div>
  );
}

export function StatusBadge({ status }: { status?: string | null }) {
  const safeStatus =
    typeof status === 'string' && status.trim().length > 0 ? status.trim() : 'N/A';
  const normalized = safeStatus.toLowerCase();
  let cls = 'border-slate-600/60 bg-slate-800/70 text-slate-200';
  if (
    ['paid', 'present', 'resolved', 'published', 'active', 'valid', 'a+', 'a'].includes(normalized)
  ) {
    cls = 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300';
  } else if (
    ['partial', 'in progress', 'late', 'ongoing', 'medium', 'high'].includes(normalized)
  ) {
    cls = 'border-amber-400/40 bg-amber-500/15 text-amber-300';
  } else if (
    ['overdue', 'absent', 'rejected', 'cancelled', 'f', 'ab', 'urgent', 'inactive'].includes(
      normalized
    )
  ) {
    cls = 'border-rose-400/40 bg-rose-500/15 text-rose-300';
  } else if (
    ['pending', 'scheduled', 'draft', 'excused', 'admin', 'faculty', 'student'].includes(
      normalized
    )
  ) {
    cls = 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200';
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider ${cls}`}
    >
      {safeStatus}
    </span>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-200">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-5 w-5 shrink-0 text-rose-300" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass-panel-subtle rounded-2xl p-10 text-center">
      <Inbox className="mx-auto h-9 w-9 text-cyan-400/70" />
      <h3 className="mt-3 font-display text-base font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-xs text-slate-400 sm:text-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PaginationBar({
  pagination,
  onPageChange,
}: {
  pagination?: PaginationMeta | null;
  onPageChange: (page: number) => void;
}) {
  if (!pagination || pagination.totalPages <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
      <span className="font-mono">
        Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!pagination.hasPrev}
          onClick={() => onPageChange(pagination.page - 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-navy-950/70 px-3 py-1.5 text-slate-200 disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <button
          type="button"
          disabled={!pagination.hasNext}
          onClick={() => onPageChange(pagination.page + 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-navy-950/70 px-3 py-1.5 text-slate-200 disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-10 sm:items-center sm:pt-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-obsidian/80 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="glass-panel relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6"
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="font-display text-lg font-bold text-white">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

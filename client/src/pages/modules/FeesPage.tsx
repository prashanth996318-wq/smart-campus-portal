import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, History, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/layouts/AppShell';
import {
  EmptyState,
  ErrorBanner,
  Modal,
  PaginationBar,
  StatCard,
  StatusBadge,
} from '@/components/ui/PortalUI';
import { InputField } from '@/components/ui/InputField';
import { campusService } from '@/services/campusService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { extractApiErrorMessage } from '@/utils/validation';
import type { FeeRecord, FeeSummary, PaginationMeta, StudentRecord } from '@/types/campus';

export function FeesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [summary, setSummary] = useState<FeeSummary | null>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [payFee, setPayFee] = useState<FeeRecord | null>(null);
  const [historyFee, setHistoryFee] = useState<FeeRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState('');

  const [feeForm, setFeeForm] = useState({
    student: '',
    title: '',
    category: 'tuition',
    semester: '5',
    totalAmount: '45000',
    dueDate: new Date(Date.now() + 86400000 * 15).toISOString().slice(0, 10),
  });

  const [payForm, setPayForm] = useState({
    amount: '',
    method: 'upi',
    note: '',
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [feeRes, sumRes] = await Promise.all([
        campusService.listFees({ page, limit: 10, status: statusFilter || undefined }),
        campusService.getFeeSummary(),
      ]);
      setFees(feeRes.data);
      setPagination(feeRes.pagination);
      setSummary(sumRes);

      if (isAdmin) {
        const sRes = await campusService.listStudents({ limit: 100 });
        setStudents(sRes.data);
      }
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load fee records.'));
    }
  }, [page, isAdmin, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await campusService.createFee({
        ...feeForm,
        semester: Number(feeForm.semester),
        totalAmount: Number(feeForm.totalAmount),
      });
      toast.success('Fee record created');
      setCreateOpen(false);
      load();
    } catch (err) {
      toast.error('Create failed', extractApiErrorMessage(err));
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payFee) return;
    try {
      await campusService.recordFeePayment(payFee._id, {
        amount: Number(payForm.amount),
        method: payForm.method,
        note: payForm.note,
      });
      toast.success('Payment recorded');
      setPayFee(null);
      setPayForm({ amount: '', method: 'upi', note: '' });
      load();
    } catch (err) {
      toast.error('Payment rejected', extractApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await campusService.deleteFee(id);
      toast.success('Fee record deleted');
      load();
    } catch (err) {
      toast.error('Delete failed', extractApiErrorMessage(err));
    }
  };

  return (
    <AppShell title="Fee Management" subtitle="Tuition ledgers, payment history & balance tracking">
      {error && <ErrorBanner message={error} onRetry={load} />}

      {summary && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Total Billed"
            value={`₹${summary.totalBilled.toLocaleString()}`}
            icon={CreditCard}
            accent="blue"
          />
          <StatCard
            label="Total Collected"
            value={`₹${summary.totalCollected.toLocaleString()}`}
            icon={CreditCard}
            accent="emerald"
          />
          <StatCard
            label="Pending Balance"
            value={`₹${summary.totalPending.toLocaleString()}`}
            icon={CreditCard}
            accent={summary.totalPending > 0 ? 'amber' : 'cyan'}
          />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="cyber-input max-w-xs"
        >
          <option value="">All Payment Statuses</option>
          <option value="pending">Pending</option>
          <option value="partial">Partial</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
        </select>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="btn-cyber-primary px-4 py-2.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            Create Fee Record
          </button>
        )}
      </div>

      {fees.length === 0 ? (
        <EmptyState title="No fee records" description="Assigned fee items will appear here." />
      ) : (
        <div className="glass-panel overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-slate-800 bg-navy-950/70 font-mono text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  {isAdmin && <th className="px-4 py-3">Student</th>}
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {fees.map((f) => (
                  <tr key={f._id} className="hover:bg-navy-900/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{f.title}</p>
                      <p className="font-mono text-[10px] uppercase text-slate-400">
                        {f.category} • Sem {f.semester}
                      </p>
                    </td>
                    {isAdmin && <td className="px-4 py-3 text-slate-300">{f.student?.name}</td>}
                    <td className="px-4 py-3 font-mono">₹{f.totalAmount.toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono text-emerald-300">
                      ₹{f.paidAmount.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-300">
                      ₹{f.remainingBalance.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {new Date(f.dueDate).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={f.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setHistoryFee(f)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-navy-950/70 px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400/50"
                          title="View payment history"
                        >
                          <History className="h-3.5 w-3.5" />
                          History ({f.transactions?.length || 0})
                        </button>
                        {isAdmin && f.remainingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayFee(f);
                              setPayForm({
                                amount: String(f.remainingBalance),
                                method: 'upi',
                                note: '',
                              });
                            }}
                            className="rounded-lg border border-cyan-400/35 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200"
                          >
                            Record Payment
                          </button>
                        )}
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
                    </td>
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Fee Record">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Student</label>
            <select
              required
              value={feeForm.student}
              onChange={(e) => setFeeForm({ ...feeForm, student: e.target.value })}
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
            label="Fee Title"
            required
            value={feeForm.title}
            onChange={(e) => setFeeForm({ ...feeForm, title: e.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block font-display text-xs uppercase text-slate-300">Category</label>
              <select
                value={feeForm.category}
                onChange={(e) => setFeeForm({ ...feeForm, category: e.target.value })}
                className="cyber-input"
              >
                <option value="tuition">Tuition</option>
                <option value="hostel">Hostel</option>
                <option value="exam">Exam</option>
                <option value="library">Library</option>
                <option value="transport">Transport</option>
              </select>
            </div>
            <InputField
              label="Total (₹)"
              type="number"
              required
              value={feeForm.totalAmount}
              onChange={(e) => setFeeForm({ ...feeForm, totalAmount: e.target.value })}
            />
            <InputField
              label="Due Date"
              type="date"
              required
              value={feeForm.dueDate}
              onChange={(e) => setFeeForm({ ...feeForm, dueDate: e.target.value })}
            />
          </div>
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Create Fee
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(payFee)}
        onClose={() => setPayFee(null)}
        title={`Record Payment — ${payFee?.title || ''}`}
      >
        <form onSubmit={handlePayment} className="space-y-3">
          <p className="font-mono text-xs text-cyan-300">
            Remaining Balance: ₹{payFee?.remainingBalance.toLocaleString()}
          </p>
          <InputField
            label="Amount (₹)"
            type="number"
            min={1}
            max={payFee?.remainingBalance}
            required
            value={payForm.amount}
            onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
          />
          <div className="space-y-1.5">
            <label className="block font-display text-xs uppercase text-slate-300">Method</label>
            <select
              value={payForm.method}
              onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
              className="cyber-input"
            >
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="cash">Cash</option>
            </select>
          </div>
          <InputField
            label="Note"
            value={payForm.note}
            onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
          />
          <button type="submit" className="btn-cyber-primary mt-2 w-full">
            Confirm Payment
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(historyFee)}
        onClose={() => setHistoryFee(null)}
        title={`Payment History — ${historyFee?.title || ''}`}
      >
        <div className="space-y-3">
          {!historyFee?.transactions || historyFee.transactions.length === 0 ? (
            <p className="text-sm text-slate-400">No payments recorded yet for this fee.</p>
          ) : (
            historyFee.transactions.map((tx) => (
              <div
                key={tx._id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-navy-950/70 p-3 text-xs"
              >
                <div>
                  <p className="font-mono font-semibold text-cyan-300">{tx.referenceId}</p>
                  <p className="mt-0.5 text-slate-400">
                    {tx.method.toUpperCase()} • {new Date(tx.paidAt).toLocaleDateString()}
                    {tx.note ? ` • ${tx.note}` : ''}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-emerald-300">
                  ₹{tx.amount.toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </Modal>
    </AppShell>
  );
}
